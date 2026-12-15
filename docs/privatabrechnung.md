# Privatabrechnung 1.2

**Laborbetrieb mit synthetischen Daten.** Eine Pilotpraxis und die fachliche Freigabe fehlen. Auch die erzeugten PDF-Belege tragen den Hinweis **TESTDATEN**. Für Übungen nur erfundene Namen, Anschriften, Steuerangaben und Zahlungsreferenzen verwenden. Keine Belege an Patientinnen, Patienten, Kostenträger oder Banken senden.

Mit **Patienten → Akte öffnen → Privatabrechnung** arbeiten Sie an einer einzelnen Akte. Unter **Rechnungen** sehen Sie den Rechnungsausgang aller Akten, auf die Sie Zugriff haben.

| Sie möchten … | Einstieg |
|---|---|
| von der bisherigen Leistungserfassung wechseln | [Installation und Rechte](#installation-und-rechte) |
| eine Rechnung vorbereiten | [Leistungen und Entwürfe](#leistungen-und-entwürfe) |
| Preise und Steuern prüfen | [Beträge und Steuerangaben](#beträge-und-steuerangaben) |
| den Entwurf freigeben, drucken oder erneut abrufen | [Ausstellen und Belege abrufen](#ausstellen-und-belege-abrufen) |
| einen Zahlungseingang zuordnen oder einen Fehler berichtigen | [Zahlungen, Storno und Erstattung](#zahlungen-storno-und-erstattung) |
| offene Beträge abgleichen oder exportieren | [Rechnungsausgang und CSV](#rechnungsausgang-und-csv) |
| den Ablauf per REST testen | [API im Labor](#api-im-labor) |

## Installation und Rechte

### Neu installieren

1. Unter **Module** die **Privatabrechnung** mit Kennung `billing` und Version `1.2.0` öffnen. Die Paketdetails im [Modulkatalog](modulkatalog.md) prüfen.
2. **Installieren** und danach **Aktivieren** wählen. Beide Schritte benötigen `core.modules.install`.
3. Mit der vorgesehenen Rolle eine synthetische Akte öffnen. Prüfen, ob die erwarteten Schaltflächen erscheinen. Bei mehreren Arbeitsplätzen die Ansicht nach einem Modulwechsel neu laden.

### Von Leistungserfassung 1.0.0 wechseln

Zuerst den lokalen Datenstand nach der Anleitung für [Sicherung und Wiederanlauf](wiederanlauf.md) sichern. Ein Rückwechsel erfordert die Wiederherstellung des alten Stands. Das Deaktivieren des Moduls setzt seine Version nicht zurück.

Als **Praxisleitung** unter **Module → Leistungserfassung → Update auf 1.2.0 prüfen** den Versionswechsel, die Formulare und die Rechte prüfen. **Sicherung und zusätzliche Rechte geprüft** bestätigen und **Update installieren** wählen. Der Aktivierungszustand bleibt erhalten. Bei einem inaktiven Modul anschließend **Aktivieren** wählen.

Das Update wird für die bekannte mitgelieferte Vorgängerversion angeboten. Eine angepasste Fassung oder ein installiertes Modul, das die bisherige Version benötigt, kann den Wechsel verhindern. Dann Paketdetails, Abhängigkeiten und lokale Version prüfen. Das Update erzeugt weder Entwürfe noch Rechnungen oder Zahlungen.

**Kontrolle nach dem Wechsel**  
Die alten Einträge unter **Leistungen** mit der bisherigen Arbeitsliste abgleichen. Datum, Ziffer, Menge, Einzelbetrag und Notizen bleiben erhalten. Die bisherige CSV-Ausgabe bleibt verfügbar. Ein alter Eintrag mit dem Verzeichnis `Sonstige` wird bei der Übernahme als Privatvereinbarung behandelt. Alte EBM- und §-302-Einträge bleiben in der Leistungsliste und sind von der Privatabrechnung ausgeschlossen.

### Wer darf was?

Die **Praxisleitung** erhält alle Abrechnungsrechte automatisch. **Behandlung** darf weiterhin Leistungen erfassen. Für Rollen mit reiner Leistungserfassung erscheint in der Akte das allgemeine Modulformular. **Empfang** und **Technische Administration** erhalten standardmäßig keinen Zugriff auf Rechnungsdaten. Zusätzliche Aufgaben lassen sich über eigene Rollen verteilen.

Alle Abrechnungsansichten setzen eine aktive Sitzung, Zugriff auf die betreffende Akte, `core.patients.read` und `core.records.read` voraus. Für die vollständige Abrechnung gehören die fünf Leserechte zusammen, damit der Zahlungsstand alle Buchungen berücksichtigt.

| Aufgabe | Modulrechte bzw. zusätzliche Voraussetzungen |
|---|---|
| Nur Leistungen lesen | `billing.service.read` |
| Leistungen erfassen | Zusätzlich `core.records.write` und `billing.service.write` |
| Rechnungsausgang und vollständige Abrechnung lesen | `billing.service.read`, `billing.draft.read`, `billing.invoice.read`, `billing.cancellation.read`, `billing.payment.read` |
| Entwurf erstellen, ändern oder verwerfen | Vollständiger Lesezugriff, `core.records.write`, `billing.draft.write` |
| Rechnung ausstellen | Vollständiger Lesezugriff, `core.records.write`, `billing.invoice.write` |
| Rechnung stornieren | Vollständiger Lesezugriff, `core.records.write`, `billing.cancellation.write` |
| Zahlung, Erstattung oder Gegenbuchung erfassen | Vollständiger Lesezugriff, `core.records.write`, `billing.payment.write` |
| PDF und CSV herunterladen | Jeweiliger Lesezugriff und `core.export.run` |

Wer Rechnungen nur vorbereiten soll, erhält das Schreibrecht für Entwürfe. Eine zweite Rolle kann die Entwürfe prüfen und ausstellen. Die Plattform erzwingt keine personelle Trennung, wenn dieselbe Person beide Rechte besitzt.

## Leistungen und Entwürfe

### Leistungen vormerken oder direkt eingeben

* **Später abrechnen.** Unter **Leistung erfassen** Datum, Verzeichnis, Ziffer, Anzahl und vereinbarten Netto-Einzelpreis in Euro eintragen. **Leistung speichern** legt einen Eintrag in der Arbeitsliste an. Unter **Leistungen → In Rechnung übernehmen** daraus einen Entwurf beginnen. Im Entwurf lassen sich über **Erfasste Leistung übernehmen** weitere freie Einträge derselben Akte hinzufügen.
* **Sofort vorbereiten.** **Rechnung anlegen** wählen, die erste Position ausfüllen und mit **Position hinzufügen** weitere Positionen erfassen. Direkte Positionen benötigen keinen vorherigen Eintrag in der Leistungsliste.

Bei verknüpften Leistungen müssen Datum, Verzeichnis, Ziffer, Menge und Einzelbetrag mit dem gespeicherten Eintrag übereinstimmen. Bei GOÄ und GOP daher den berechneten Preis mit dem vorgemerkten Betrag vergleichen. Alte Nullbeträge, ein künftiges Leistungsdatum und ungeeignete Ziffern verhindern die Übernahme. Bei Abweichungen die ursprüngliche Erfassung und die fachliche Grundlage klären. Interne Leistungsnotizen gelangen in die Leistungs-CSV, aber nicht in den Rechnungstext.

### Entwurf speichern und ändern

1. Empfänger und Anschrift prüfen. Rechnungsempfänger und behandelte Person können verschieden sein. Das PDF nennt die behandelte Person samt Geburtsdatum. Vor der Freigabe prüfen, wer diese Angaben erhalten darf.
2. Rechnungssteller, Praxisanschrift und Steuernummer oder USt-IdNr. prüfen. Der Editor schlägt Praxisname und Adresse des ersten Standorts vor, soweit vorhanden.
3. Zahlungsziel und Zahlungshinweise eintragen. Neue Entwürfe schlagen 14 Tage ab heute vor. Das Ziel muss beim Speichern und Ausstellen mindestens auf den aktuellen Tag fallen. Der optionale Rechnungstext erscheint auf dem Rechnungs-PDF.
4. Eine bis 50 Positionen mit jeweils 1 bis 999 Einheiten und einem Leistungsdatum bis einschließlich heute erfassen. [Preisgrundlage](gebuehren.md), Steuerangaben und Summe prüfen. **Entwurf speichern** wählen. Der Entwurf hat eine Versionsnummer und verbraucht keine Rechnungsnummer.
5. Unter **Entwurf bearbeiten** Änderungen speichern. Jede Speicherung erzeugt eine neue Fassung. Wenn zwischenzeitlich jemand anders gespeichert, ausgestellt oder verworfen hat, den aktuellen Stand neu laden und die Angaben vergleichen.

Die Speicherung reserviert verknüpfte Leistungen. **Zum Beleg** führt zur zugehörigen Fassung. Werden Positionen aus einem Entwurf entfernt, gibt die nächste Speicherung diese Verknüpfungen wieder frei. **Entwurf verwerfen → Verwerfen bestätigen** gibt alle Verknüpfungen frei. Die verworfene Fassung bleibt in der Akte einsehbar. Bei direkt eingegebenen Positionen ohne Verknüpfung kann die Anwendung eine doppelte Abrechnung derselben Behandlung nicht erkennen.

## Beträge und Steuerangaben

Die [Gebührenanleitung](gebuehren.md) erläutert die lokale GOÄ-/GOP-Auswahl, manuelle Quellenstände, Faktoren, Begründungen, Mindestdauer, Analogansätze und Kombinationshinweise. Diese Hinweise erfordern eine fachliche Prüfung. Die Gebührenauswahl ist unvollständig.

* **Privatvereinbarung** verwendet den frei vereinbarten Netto-Einzelpreis von 0,01 bis 100.000,00 Euro. Die Praxis dokumentiert die passende Preisgrundlage und Fassung.
* **GOÄ und GOP** berechnen den Einzelbetrag aus Punktzahl und Faktor und runden einmal pro Einheit auf Cent. Danach wird der Einzelbetrag mit der Anzahl multipliziert.
* **Umsatzsteuer** gilt einheitlich für die gesamte Rechnung. Bei **Steuerfrei** ist der Grund einzutragen. Bei **7 %** und **19 %** muss das Befreiungsfeld entfallen. Die Steuer wird einmal auf die Summe der Netto-Positionen berechnet und auf Cent gerundet. Für unterschiedliche steuerliche Behandlungen getrennte Entwürfe vorbereiten. Der Bruttobetrag muss zwischen 0,01 und 9.999.999,99 Euro liegen.

**Rechenprobe mit frei gewählten Testwerten**  
Zwei Einheiten zu je 39,50 Euro ergeben 79,00 Euro netto. Mit der Testauswahl **Steuerfrei** ergibt sich ein Gesamtbetrag von 79,00 Euro. Mit dem rein rechnerischen Testwert 19 % ergeben sich 15,01 Euro Steuer und 94,01 Euro brutto. Daraus folgt keine steuerliche Einordnung einer bestimmten Therapie.

Für die fachliche Prüfung der Rechnungsangaben ist [§ 14 UStG, insbesondere Absatz 4](https://www.gesetze-im-internet.de/ustg_1980/__14.html) relevant. Namen, Anschriften, steuerliche Kennung, Ausstellungsdatum, eindeutige Nummer, Umfang und Art der Leistung, Leistungszeitpunkt, Entgelt und Steuerangaben im jeweiligen Fall prüfen. Die Software entscheidet weder über die Steuerpflicht noch über die Zulässigkeit einer Befreiung. Eine Eingabe im Feld für die Steuernummer wird inhaltlich nicht verifiziert.

## Ausstellen und Belege abrufen

1. Unter **Rechnungen** den aktuellen Entwurf wählen und **Rechnung ausstellen** öffnen. Empfänger, Praxis, behandelte Person, Leistungen, Hinweise, Steuerangaben, Betrag und Zahlungsziel kontrollieren.
2. Das Kontrollkästchen nach der Prüfung markieren und **Ausstellung bestätigen** wählen. Der Server prüft den Entwurf erneut. Bei geänderten personenbezogenen Daten oder Berechnungsgrundlagen den Entwurf aktualisieren, erneut speichern und prüfen.
3. **Rechnung als PDF** lädt das Original herunter. Die Ausgabe basiert auf dem gespeicherten Rechnungsstand. Spätere Änderungen an Stammdaten, Zahlungen oder Stornos verändern ihn nicht. Der Download vergibt keine weitere Nummer. Für Entwürfe gibt es eine Bildschirmprüfung, keinen Rechnungsbeleg.

**Nummernfolge**  
Der Server verwendet das aktuelle Datum in der Zeitzone `Europe/Berlin`. Rechnungen und vollständige Stornos teilen sich eine praxisweite Folge über die Abrechnungsmodule hinweg. Bei einem leeren Testbestand können beispielsweise `RE-2026-000001`, `ST-2026-000002` und `RE-2026-000003` entstehen. Das Jahr stammt vom Belegdatum. Der Zähler läuft über den Jahreswechsel weiter. Die Nummer wird erst in der Transaktion für die jeweilige Ausstellung vergeben. Zahlungen, Erstattungen und Gegenbuchungen erhalten eigene Buchungskennungen.

**PDF-Dateien sind unverschlüsselt.** Der Download erzeugt lokale Kopien. Das System verschickt keine Rechnungen. Die PDF-Ausgabe enthält keine strukturierte E-Rechnung wie XRechnung oder ZUGFeRD. Zur Abgrenzung siehe die [FAQ des Bundesfinanzministeriums zur E-Rechnung](https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html).

## Zahlungen, Storno und Erstattung

| Situation | Vorgehen | Ergebnis |
|---|---|---|
| Zahlung ist eingegangen | **Zahlung erfassen**, Betrag, Buchungsdatum, Zahlungsart und optional Referenz eintragen, prüfen und **Zahlung buchen** | Teilbetrag führt zu **Teilbezahlt**, vollständiger Ausgleich zu **Bezahlt** |
| Zahlung oder Erstattung wurde falsch erfasst | Unter **Buchungen → Buchung korrigieren** den Grund angeben, Gegenbetrag prüfen und **Korrektur buchen** | Der ursprüngliche Eintrag bleibt erhalten. Eine Gegenbuchung hebt ihn vollständig auf. Bei Bedarf anschließend die richtige Buchung erfassen. |
| Ausgestellte Rechnung ist fehlerhaft | **Rechnung stornieren**, Grund angeben, Zahlungsstand prüfen und **Storno bestätigen** | Vollständiger negativer Stornobeleg mit Bezug zum Original. Ohne Zahlung lautet der Status **Storniert**, mit vorhandenem Guthaben **Erstattung offen**. |
| Betrag wurde nach Storno zurückgezahlt | **Erstattung erfassen**, tatsächlich zurückgezahlten Betrag, Datum, Zahlungsart und Grund angeben, prüfen und **Erstattung buchen** | Teilbeträge verringern das Guthaben. Bei vollständigem Ausgleich lautet der Status **Storniert**. |
| Korrigierte Rechnung wird benötigt | Bei der stornierten Rechnung **Neu berechnen** wählen, übernommene Daten und neues Zahlungsziel prüfen, korrigieren, speichern und ausstellen | Eigenständige neue Rechnung mit neuer Nummer. Offene Erstattungen der ursprünglichen Rechnung bleiben separat zu klären. |

Die Buchungen dokumentieren Vorgänge lokal. Es gibt keine Bankanbindung. Vor einer Buchung den tatsächlichen Zahlungseingang oder die Rückzahlung außerhalb der Anwendung abgleichen. Verfügbare Zahlungsarten sind **Überweisung**, **Bar**, **Karte** und **Sonstige**. Referenzen und Begründungen erscheinen auf den zugehörigen Belegen. Unter **Buchungen → Beleg als PDF** lässt sich jede einzelne Buchung abrufen. **Storno als PDF** lädt den gesonderten Stornobeleg.

### Welche Grenzen gelten?

* Das Buchungsdatum liegt zwischen dem letzten Vorgang und heute, frühestens am Tag der Rechnung bzw. des Stornos. Eine Gegenbuchung erhält das heutige Datum.
* Ein Zahlungseingang darf den offenen Betrag nicht übersteigen. Nach einem Storno sind weitere Zahlungseingänge gesperrt. Erstattungen sind erst nach Storno und höchstens bis zur Höhe des verbleibenden Guthabens möglich.
* Jede Zahlung oder Erstattung lässt sich einmal vollständig korrigieren. Eine Korrekturbuchung selbst kann nicht erneut korrigiert werden. Würde der neue Zahlungsstand negativ oder höher als der ursprüngliche Gesamtbetrag, zuerst die davon abhängige Buchung prüfen.
* Pro Rechnung ist ein vollständiges Storno möglich. Teilstornos sind nicht vorgesehen. Das Storno gibt verknüpfte Leistungen frei. Bei einer erneuten Abrechnung auf zwischenzeitliche Reservierungen achten.

### Durchlauf mit dem Testbetrag 79,00 Euro

| Schritt | Gebucht, kumuliert | Saldo | Status |
|---|---:|---:|---|
| Rechnung ausstellen | 0,00 € | 79,00 € | Offen |
| Versehentlich 30,00 € als Zahlung erfassen | 30,00 € | 49,00 € | Teilbezahlt |
| Falsche Zahlung korrigieren | 0,00 € | 79,00 € | Offen |
| Richtigen Testbetrag von 20,00 € erfassen | 20,00 € | 59,00 € | Teilbezahlt |
| Vollständig stornieren | 20,00 € | −20,00 € | Erstattung offen |
| Rückzahlung von 20,00 € erfassen | 0,00 € | 0,00 € | Storniert |

## Rechnungsausgang und CSV

Unter **Rechnungen** bei Bedarf das Abrechnungsmodul wählen. Nach Rechnungs- oder Stornonummer, Namen oder Geburtsdatum suchen und den Status eingrenzen. Ein Klick auf eine Zeile öffnet die zugehörige Akte. **Aktualisieren** lädt den aktuellen Stand einschließlich zwischenzeitlicher Buchungen anderer Arbeitsplätze.

* **Offene Posten** umfasst alle positiven Salden einschließlich teilbezahlter Rechnungen. **Überfällig** ist der Teil davon, dessen Zahlungsziel vor dem heutigen Tag liegt. Diese beiden Kennzahlen nicht addieren.
* **Erstattung offen** summiert die Beträge, die nach einem Storno noch zurückzuzahlen sind. Entwürfe erzeugen keine Forderung. Die Kennzahlen beziehen sich auf alle zugänglichen Akten im ausgewählten Modul, auch wenn die Liste gefiltert ist.
* **Alle Rechnungen als CSV** exportiert alle zugänglichen ausgestellten Rechnungen des Moduls, unabhängig von Suchfeld und Statusfilter. Die Datei enthält Name, Nummern, Datum, Zahlungsziel, Status und Centbeträge. Storno und negativer Stornobetrag stehen in der Zeile des Originals. Der Saldo entspricht Rechnungsbetrag plus Stornobetrag abzüglich des vorzeichenbehafteten Zahlungsstands. Einzelbuchungen und Entwürfe sind im Export nicht enthalten.
* **Leistungen als CSV** in der Akte exportiert die dort erfassten Leistungen einschließlich interner Notizen. Direkt im Entwurf angelegte Zeilen sind keine vorgemerkten Leistungen. Die Leistungs-CSV ist daher kein Rechnungsausgang.

Beide Dateien enthalten sensible Angaben und liegen nach dem Download unverschlüsselt vor. Aufbewahrung, Zugriff und Löschung der Testkopien lokal organisieren.

## API im Labor

Die Beispiele verwenden das mitgelieferte Modul `billing`. Der [Server](../server/modules/billing.ts) prüft jeden Befehl, berechnet Summen selbst und liefert bei Erfolg **HTTP 201** mit `{"id":"…"}` für den neu angelegten Datensatz. Die [gemeinsamen Typen](../shared/billing.ts) beschreiben die Antworten. Die generische Modulroute `/entries` ist für die Erfassung von Leistungen vorgesehen. Direkte Finanzbuchungen über diese Route lehnt der Server ab.

### Sitzung und Endpunkte

Mit einer gültigen lokalen OpenHealth-Sitzung am selben Ursprung arbeiten. Nach der Anmeldung liefert `GET /api/v1/me` mit dem Sitzungscookie das Feld `sessionId`. Für die folgenden Aufrufe das Cookie beibehalten und `X-OpenHealth-Session` auf diese Kennung setzen. Bei schreibenden Aufrufen zusätzlich `Content-Type: application/json` verwenden. Sitzungsdaten gehören weder in Beispielskripte noch in Protokolle.

Alle Tabellenpfade beginnen mit `/api/v1/modules/billing`. Platzhalter durch vollständige UUIDs aus der Testinstallation ersetzen.

| Methode und Pfad | Inhalt |
|---|---|
| `GET /billing` | Rechnungsausgang einschließlich aktiver Entwürfe im erlaubten Aktenumfang |
| `GET /billing/export` | Rechnungsausgang als CSV-Datei in UTF-8 mit Semikolon als Trennzeichen |
| `GET /patients/{patientId}/billing` | Objekt mit `services`, `drafts`, `invoices` und `reserved` |
| `POST /patients/{patientId}/billing` | Je Anfrage genau ein Befehl aus den Beispielen |
| `GET /patients/{patientId}/billing/{documentId}/print` | PDF zur UUID der Rechnung, des Stornos oder einer einzelnen Buchung |
| `POST /patients/{patientId}/entries` | Vorgemerkte Leistung mit `formId: "service"` und `values` |
| `GET /patients/{patientId}/forms/service/export` | Leistungs-CSV im JSON-Feld `text` |

Damit lautet der vollständige Pfad zur Gesamtübersicht `/api/v1/modules/billing/billing`. Für eine konkrete Akte lautet er `/api/v1/modules/billing/patients/{patientId}/billing`.

Der [OpenAPI-Vertrag](../server/openapi-billing.json) beschreibt die vollständigen Nachrichten. Bei `pay`, `refund`, `correct` und `cancel` sendet der Browser das optionale Feld `expectedRevision`. Der Wert ist die Länge von `payments` einschließlich Erstattungen und Gegenbuchungen plus eins bei vorhandenem Storno. Bei einer Abweichung antwortet der Server mit HTTP 409. Dann die Abrechnung aktualisieren und den Vorgang neu prüfen.

**Wiederholungen nach Verbindungsabbruch**
Für jeden neuen Schreibvorgang eine frische UUID als `Idempotency-Key` senden. Bei einem unmittelbaren Wiederholungsversuch denselben Schlüssel, dieselbe Sitzung, denselben Pfad, denselben Inhaltstyp und dieselbe Nutzlast einschließlich Feldreihenfolge verwenden. Die [Wiederholungslogik](../server/operations.ts) speichert erfolgreiche Antworten und bereinigt Einträge nach 24 Stunden bei weiteren Schreibvorgängen. Ohne Schlüssel gibt es keinen solchen Wiederholungsschutz. Bei Sitzungswechsel, länger zurückliegendem Abbruch oder unklarem Status zuerst die Akte neu lesen und den Stand abgleichen.

### 1. Entwurf anlegen

Das Beispiel nimmt den **15. Dezember 2026** als Testtag an. Vor dem Ausprobieren die Leistungs- und Buchungstage sowie das Zahlungsziel an den aktuellen Berliner Kalendertag anpassen. Steuergrund und Kennung sind synthetische Testzeichenfolgen. Alle Geldbeträge in der API sind ganze Cent. Für den Testfall mit 79,00 Euro den folgenden JSON-Inhalt an `POST /api/v1/modules/billing/patients/{patientId}/billing` senden.

```json
{
  "action": "draft",
  "input": {
    "issuer": "Testpraxis Nord",
    "issuerAddress": "Laborweg 1\n00000 Testort",
    "taxId": "TEST-STEUERNUMMER",
    "recipient": "Robin Testperson",
    "recipientAddress": "Beispielweg 2\n00000 Testort",
    "terms": "Laborbeleg ohne Zahlungsaufforderung",
    "note": "Nur für die lokale Übung",
    "due": "2026-12-29",
    "taxRate": 0,
    "exemption": "Testfall Steuerbefreiung",
    "items": [
      {
        "scheme": "Privat",
        "code": "P1",
        "description": "Übungsbehandlung",
        "date": "2026-12-15",
        "quantity": 2,
        "amount": 3950,
        "version": "Testvereinbarung 1"
      }
    ]
  }
}
```

Die Antwort-ID ist die Kennung der Entwurfsfassung. Beim erneuten Lesen sollte `data.net` gleich `7900`, `data.tax` gleich `0` und `data.total` gleich `7900` sein. Patientennamen, Geburtsdatum, Nummern, Summen und Salden erzeugt der Server. Als Quellenverknüpfung kann eine Position zusätzlich `serviceId` aus `services[].id` enthalten. In `reserved` ist diese ID der aktuell reservierenden Entwurfs- oder Rechnungs-ID zugeordnet.

**Alternative Position für einen zweiten Test**  
Eine Position aus dem lokalen Verzeichnis sieht beispielsweise so aus. Sie ersetzt die Privatposition im Feld `items`. Damit ändern sich alle folgenden Beispielbeträge. Der Faktor `230` entspricht 2,30. Das Ergebnis beträgt 1.072 Cent vor Steuer. Bei GOÄ und GOP das Feld `amount` weglassen.

```json
{
  "scheme": "GOÄ",
  "section": "B",
  "code": "1",
  "description": "Beratung, auch telefonisch",
  "date": "2026-12-15",
  "quantity": 1,
  "points": 80,
  "factor": 230,
  "version": "OpenHealth · GOÄ/GOP 2026.12 · Auswahl 1"
}
```

### 2. Entwurf ändern, verwerfen oder ausstellen

Zum Ändern erneut `action: "draft"` mit vollständigem `input` senden und auf derselben Ebene wie `action` das Feld `previous` mit der aktuellen Entwurfs-ID ergänzen. Die neue Fassung erhält eine neue ID. Für die nächste Aktion diese ID verwenden. `root` verbindet die Fassungen und dient nicht als Ersatz für die aktuelle ID.

Bei Bedarf lässt sich eine ungenutzte Fassung mit `{"action":"discard","draftId":"<aktuelle UUID>"}` verwerfen. Für das folgende Beispiel den Entwurf behalten, prüfen und freigeben. Alle folgenden JSON-Befehle gehen an denselben patientenbezogenen POST-Endpunkt. Die Beispiel-UUIDs durch die tatsächlich zurückgelieferten Kennungen ersetzen.

```json
{
  "action": "issue",
  "draftId": "11111111-1111-4111-8111-111111111111",
  "confirmed": true
}
```

Die Antwort-ID ist jetzt die Rechnungs-ID. Sie steht im folgenden Beispiel für `22222222-2222-4222-8222-222222222222`. Das Original mit `GET /api/v1/modules/billing/patients/{patientId}/billing/{invoiceId}/print` abrufen. Eine vergebene Rechnungsnummer wie `RE-2026-000001` ist keine UUID.

### 3. Zahlung und Gegenbuchung

Für den Test der Korrekturfunktion zunächst 30,00 Euro dokumentieren.

```json
{
  "action": "pay",
  "invoiceId": "22222222-2222-4222-8222-222222222222",
  "date": "2026-12-15",
  "amount": 3000,
  "method": "Überweisung",
  "reference": "TEST-01"
}
```

Die ID dieser Zahlung als `paymentId` einsetzen. Der Server erzeugt die Gegenbuchung mit umgekehrtem Vorzeichen. Datum, Zahlungsart und Betrag der Gegenbuchung nicht mitsenden.

```json
{
  "action": "correct",
  "invoiceId": "22222222-2222-4222-8222-222222222222",
  "paymentId": "33333333-3333-4333-8333-333333333333",
  "reason": "Betrag im Test falsch erfasst"
}
```

Danach den Befehl `pay` mit `amount: 2000`, `reference: "TEST-02"` und **neuem** Vorgangsschlüssel senden. Der erwartete Stand ist `paid: 2000` und `balance: 5900`.

### 4. Stornieren und Rückzahlung erfassen

```json
{
  "action": "cancel",
  "invoiceId": "22222222-2222-4222-8222-222222222222",
  "reason": "Fehlerhafte Empfängeranschrift im Test",
  "confirmed": true
}
```

Die Antwort-ID gehört zum Stornobeleg. Im neu geladenen Rechnungsobjekt stehen `cancellation.id`, `cancellation.number` und der Saldo `-2000`. Für die Erstattung weiterhin die **ursprüngliche Rechnungs-ID** verwenden. Den Betrag als positive Centzahl übergeben. Die Software speichert die Erstattung mit negativem Vorzeichen.

```json
{
  "action": "refund",
  "invoiceId": "22222222-2222-4222-8222-222222222222",
  "date": "2026-12-15",
  "amount": 2000,
  "method": "Überweisung",
  "reference": "TEST-03",
  "reason": "Rückzahlung nach Teststorno dokumentiert"
}
```

Zum Abschluss erneut lesen. Erwartet werden `status: "Storniert"`, `paid: 0` und `balance: 0`. Für weitere PDFs jeweils `cancellation.id` oder die passende Kennung aus `payments[].id` als `documentId` verwenden.

### Fehler einordnen

| HTTP | Häufiger Anlass | Nächster Schritt |
|---|---|---|
| 400 | Ungültiger Betrag, veraltetes Zahlungsziel, fehlender Steuergrund, unpassende Gebühr oder Buchung vor dem letzten Vorgang | Feldangaben und die Fehlermeldung unter `error` prüfen |
| 401 | Sitzung abgelaufen oder Sitzungskennung stimmt nicht mehr | Neu anmelden und den aktuellen Stand laden |
| 403 | Fehlende Rechte oder unzulässiger Schreibweg | Rolle, Aktenzugriff und aufgerufene Route prüfen |
| 404 | Akte oder Beleg ist unter der verwendeten Kennung nicht zugänglich | Aktenbezug und vollständige UUID abgleichen |
| 409 | Veraltete Fassung, reservierte Leistung, bereits storniert, überhöhter Betrag oder wiederverwendeter Schlüssel | Stand neu laden und mit der beabsichtigten Aktion abgleichen |
| 423 | Ablauf durch die Pilotsimulation gesperrt | Pilotstatus und zulässige Abläufe mit der Praxisleitung prüfen |

## Grenzen der Version 1.2

Die Laborfunktion umfasst private Einzelrechnungen in Euro. Es fehlen insbesondere eine fachlich vollständig geprüfte Gebührenordnung, die GKV-Abrechnung, eine Bankanbindung, automatischer Versand, ein strukturiertes E-Rechnungsformat und eine automatische steuerliche oder rechtliche Prüfung. Eine Einstufung als produktionsreifes Abrechnungssystem, eine Zertifizierung und eine Abnahme in einer Pilotpraxis liegen nicht vor. Die lokalen Prüfungen und Beispielrechnungen dienen der Vorbereitung einer solchen Abnahme.
