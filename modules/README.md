# Module für OpenHealth entwickeln

Das [Physiotherapie-Modul](./physiotherapy/manifest.json) definiert die
Formulare, Heilmittel, Vorlagen und Regeln für den Abschluss. Es nutzt
die Serienfunktion des SDK. Das [Ergotherapie-Beispiel](../docs/examples/ergotherapie.json)
verwendet denselben Vertrag mit eigenen Leistungsarten und eigener Vorlage.
Das Beispiel lässt sich separat importieren. Es ist keine weitere
vorinstallierte Fachrichtung.

Für begrenzte Gruppenplätze enthält das [Studio](../docs/studio.md)
ein Beispiel mit [Manifest, Probe und Übung](../docs/examples/gruppenangebot/).
Die serverseitige Platzvergabe behandelt gleichzeitige Anmeldungen und
Nachrücken. Empfang und Behandlung erhalten unterschiedliche Formularrechte.

## Ein eigenes Formular hinzufügen

1. Die Datei [Gesprächsprotokoll](gespraech/manifest.json) kopieren und
   mindestens `id`, `name`, `description` und `author` anpassen. Eine neue
   eindeutige Kennung wie `praxisgespraech` wählen. `core` ist reserviert.
2. Unter **Module → Manifest importieren** die JSON- oder YAML-Datei auswählen und in der
   Vorschau Formulare, Quelle und Rechte prüfen. Die Vorschau speichert nichts.
3. Das Modul installieren und anschließend separat aktivieren. Der Browserimport
   erfordert keinen neuen Build. Die Installation benötigt `core.modules.install`.
4. Unter **Einstellungen → Rollen & Rechte** die Freigabe prüfen und mit
   einem berechtigten Konto in einer synthetischen Akte einen Eintrag anlegen.

Für eine Auslieferung im Quellpaket stattdessen einen Unterordner mit dem
Namen der neuen Kennung und genau einer Datei `manifest.json`, `manifest.yaml`
oder `manifest.yml` anlegen. Nach `npm ci`
mit dem unten beschriebenen Prüfprogramm testen. Den Entwicklungsserver neu
starten oder mit `docker compose up -d --build --wait app` das Image neu bauen.
Der Katalog bietet das Modul dann zur Installation an.

```json
{
  "id": "gespraech",
  "name": "Gesprächsprotokoll",
  "version": "1.0.0",
  "author": "Beispielpraxis",
  "description": "Gespräch und Vereinbarungen dokumentieren.",
  "kind": "declarative",
  "apiVersion": 1,
  "permissions": ["entries:read", "entries:write"],
  "dependencies": [],
  "forms": [{
    "id": "protokoll",
    "name": "Gespräch",
    "fields": [
      { "id": "datum", "type": "date", "label": "Datum", "required": true },
      { "id": "text", "type": "textarea", "label": "Vereinbarungen", "required": true }
    ]
  }]
}
```

## SDK und Prüfung

Der [TypeScript-Vertrag](../shared/modules.ts) exportiert `ModuleManifest`,
`ModuleForm`, `ModuleField`, `NewModuleEntry` und `ModuleEntry`. Mit
`moduleManifest.parse(objekt)` lässt sich ein Manifest vorab prüfen.
Der Prüfbefehl kontrolliert zusätzlich den Ordnernamen, die Dateigröße,
die API-Version und die unterstützte Laufzeit.

```sh
node --import tsx server/modules/check.ts modules/gespraech
node --import tsx server/modules/check.ts modules/physiotherapy
node --import tsx server/modules/check.ts --schema > /tmp/openhealth-manifest.schema.json
```

Das [JSON-Schema](manifest.schema.json) unterstützt die Autovervollständigung im Editor.
Regeln zu eindeutigen Kennungen, Feldgrenzen und Verweisen prüft das
TypeScript-Schema zusätzlich. Die Datei darf höchstens 128 KiB groß sein.
Modul- und Formularkennungen beginnen mit einem Kleinbuchstaben und enthalten bis zu
63 Kleinbuchstaben, Ziffern oder Bindestriche. Für die Verteilung mit dem Quellcode entspricht die
Modulkennung dem Ordnernamen. Feldnamen erlauben nach dem ersten Zeichen
zusätzlich Großbuchstaben. Namen aus dem JavaScript-Objektprototyp bleiben
gesperrt. YAML 1.2 ist auf ein Dokument ohne Aliase, doppelte Schlüssel
oder eigene Tags beschränkt. Die Vorschau liefert in beiden Formaten
dasselbe geprüfte JSON. Nur dieses Manifest wird installiert.

| Feldtyp | Format des JSON-Werts |
| --- | --- |
| `text`, `textarea` | Zeichenkette mit maximal 500 bzw. 10.000 Zeichen |
| `date` | Kalendertag im Format `JJJJ-MM-TT` |
| `number` | Ganzzahl, optional begrenzt durch `min` und `max` im Manifest |
| `select` | Ein Wert aus der Liste `options` |
| `reference` | UUID eines vorhandenen Eintrags aus dem zuvor definierten Formular `formId` im selben Modul und derselben Akte |

Jedes Formular hat 1 bis 50 Felder. Ein Manifest enthält bis zu 20 Formulare.
Das erste Feld eines referenzierten Formulars sollte eine gut erkennbare
Bezeichnung liefern. Mindestens ein Feld jedes Eintrags muss ausgefüllt sein.
Optionale Felder können beim Schreiben entfallen.

Mit `"count": {"formId": "session", "fieldId": "series"}` an einem
Zahlenfeld mit `min` ab 1 zählt die Ansicht alle passenden Verweise.
Bei Serien ersetzt der geprüfte Leistungsstand diese einfache Zählung.

## Serien mit Terminbezug

Für einen eigenen Ablauf zuerst das zweite Beispiel kopieren. Die
Eigenschaft `series` aktiviert einen festen, in [TypeScript](../shared/modules.ts)
validierten Satz aus sieben Formularen. Die Reihenfolge der Verweise,
Kennungen, Typen und Pflichtfelder beibehalten. Das Manifest legt
`appointmentType`, die Leistungsarten in `series.treatment`, die
Bezeichnungen und bis zu 20 Textvorlagen fest. Mit `requireReport`
wählt der Autor die Berichtspflicht. Die erste Version unterstützt
`evidence: required` und `overflow: review`.

| Formular | Bedeutung |
| --- | --- |
| `series` | Verordnung mit 1 bis 999 Einheiten und organisatorischen Angaben. Das Ziel bleibt klinisch. |
| `session` | Dokumentation mit Referenz auf die Serie und einen passenden Termin samt Revision. Ein zusätzlicher Kontakt benötigt eine Begründung. |
| `proof` | Nachträgliche Bestätigung einer offenen Sitzung, im Altbestand auch mit Terminzuordnung. |
| `plan`, `interim` | Übungsplan und Zwischenbefund. |
| `report`, `close` | Bericht und bestätigter Abgleich oder begründeter Abbruch. |

[API-Prüfung](../server/modules/series.ts) und [Zählung](../shared/series.ts)
nutzen die gleichen Verweise unabhängig vom Modulnamen. Der Kalenderstatus
allein zählt keine Einheit. Für die Vollansicht sind die Leserechte an
allen Formularen, an der Akte und am Kalender nötig. Bei einzelnen
Leserechten gibt es eine Teilansicht ohne Summen. Das eigene Recht
`<modul>.series.schedule` gibt zusammen mit Patientenlese- und Kalenderrechten
die organisatorische Ansicht frei. Die Standardrollen Empfang, Behandlung
und Leitung erhalten es bei der Installation. Das Recht erlaubt keine
Einsicht in Sitzungen. Für die Zuordnung eines Termins beim Dokumentieren
ist zusätzlich `core.calendar.manage` nötig.

Der [Serienvertrag](../server/openapi-series.json) ergänzt die
[Terminplanung](../server/openapi-calendar.json). Die aktive Regel
„Termin abgesagt“ kann im Aufgabenbereich eine Wiedervorlage erzeugen.
Das [Handbuch](../docs/physiotherapie.md) zeigt den vollständigen Ablauf.

## Serien mit Kontingent

**OpenHealth 1.5.0-alpha.1 · Schema 14 · Psychotherapie 1.2.0 · API v1**

`"quotaSeries": {"unit":"Einheit"}` aktiviert den zweiten deklarativen
Serienvertrag. Er lässt sich mit eigener Modulkennung einsetzen und schließt
`series` und formularbezogene Dateiausgaben aus. Die Vorlage ist das
[Psychotherapie-Manifest](psychotherapy/manifest.json). Über die bestehende
Route `POST /modules/:id/patients/:patientId/entries` einen Eintrag als
`{formId, values}` übergeben. Verweise sind UUIDs aus derselben Akte im
selben Modul. Die Übersichten verwenden die [gemeinsamen Berechnungen](../shared/quota.ts).

| Formular | Pflichtfelder | Optionale Angaben |
| --- | --- | --- |
| applications | name, date, stage | notes, followUp |
| decision | application, date, stage | notes, followUp |
| quota | name, date, units, application bei Neuanlage | notes, reviewOn |
| adjustment | quota, date, delta, reason | keine |
| session | quota, date, report | next, units mit Standardwert 1, duration, setting, goal, methods |
| report | quota, date, kind, notes | keine |
| close | quota, date, kind, report beim Abschluss, reason bei Abbruch oder Rest | bei Abbruch optional aktueller Abschlussbericht |

Der Validator akzeptiert den [Vertrag 1.1.0](psychotherapy/1.1.0.json)
oder den vollständigen erweiterten Vertrag des [Moduls 1.2.0](psychotherapy/manifest.json).
Die neuen Felder müssen in der erweiterten Formulardefinition vorhanden
sein. Ihre Werte bleiben bei der Eingabe optional.

- `followUp` ist ein Datum für Anträge in Vorbereitung oder nach
  Einreichung. Nur der jüngste gültige Stand bestimmt die Wiedervorlage.
  Ein fehlender Wert beendet sie ebenso wie Bewilligung und Ablehnung.
  `reviewOn` ist ein gesondertes Datum für die Kontingentprüfung. Beide
  dürfen in der Zukunft liegen, frühestens am Tag des zugehörigen Eintrags.
- `duration` ist eine ganze Zahl von 1 bis 480 Minuten. `setting` verwendet
  die Auswahlliste des jeweiligen Moduls. Das Muster bietet Einzelgespräch,
  Gruppengespräch und Bezugspersonengespräch an. `goal` und `methods` sind
  mehrzeilige Texte für Sitzungsziel und Interventionen. Ausschließlich
  `units` bestimmt, wie viele Einheiten eine Sitzung verbraucht.

Zustandswerte, Grenzen, Zähler und Bezugstypen entsprechen dem Muster.
Das [Prüfprogramm](../server/modules/check.ts) kontrolliert die Struktur.
Die [Serverregeln](../server/modules/quota.ts) ergänzen Zustandsfolge,
Datumsprüfung und Sperre des zugehörigen Eintrags. Die Summe folgt aus
Anfangswert plus Änderungen abzüglich der Einheiten aller Sitzungen.
Bei der Übernahme über das [Laborformat](../docs/examples/psychotherapie.json)
stehen Quellkennungen anstelle der UUIDs. Die gleichen Regeln gelten dort
schon für die Vorschau. Die Testdatei setzt das aktive Modul 1.2.0 voraus.
Sie enthält eine Testperson und acht Einträge. Erwartet werden sechs
bewilligte Einheiten, drei verbrauchte und drei verbleibende Einheiten.

Die [Arbeitsliste Kontingente](../docs/kontingentliste.md) erfordert alle
vier Verwaltungsleserechte für `applications`, `decision`, `quota` und
`adjustment`. Für Verbrauch, Rest, Sitzungszahl, Abschluss und die
klinischen Filter kommen sämtliche Leserechte für `session`, `report`
und `close` hinzu. Verfügt ein Konto nur über die Verwaltungsrechte,
bleibt der hinterlegte Prüftermin unabhängig vom klinischen Abschluss
sichtbar. Einträge, Filter und Zähler berücksichtigen die freigegebenen
Akten des Teams oder der Vertretung.

Für `session` und `report` lädt das Formular den eigenen
[Modulentwurf](../docs/modulentwuerfe.md) und speichert Änderungen
automatisch. Entwürfe sind nach Konto, Akte, Modul, Kontingent und
Formular getrennt. Auch das Lesen erfordert die passenden Schreibrechte.
Nach einem Abschluss durch eine andere Person kann das ursprüngliche
Konto seinen Entwurf noch lesen oder verwerfen. Ein Entwurf verbraucht
keine Einheit. Der vollständige [Offline-Ausstieg](../docs/ausstieg.md)
umfasst die Entwürfe, die [Aktenkopie](../docs/aktenkopie.md) lässt sie aus.

Beim Speichern über `PUT …/quota-drafts/:quotaId/:form` stehen die
Zwischenwerte als Zeichenketten in `values`. Den Kontingentverweis
enthält bereits der Pfad. Für den endgültigen Eintrag über `POST …/entries`
die vollständigen typisierten Werte einschließlich `values.quota`
verwenden. Die zuletzt bestätigte Entwurfsrevision als `draftRevision`
neben `formId` und `values` mitsenden. Dann prüft der Server die Revision
und entfernt den Entwurfsinhalt in derselben Transaktion, in der er den
Eintrag anlegt. Bei einem Konflikt (HTTP 409) den Stand abgleichen.

Die [Anleitung](../docs/psychotherapie.md) beschreibt Rollen, Abschluss
und Versionswechsel. Ausschließlich synthetische Labordaten verwenden.
Die unabhängige fachliche Abnahme steht aus.

## Privatabrechnung

Das optionale Objekt `"invoicing":{"currency":"EUR"}` aktiviert für
deklarative Module die [Privatabrechnung](../docs/privatabrechnung.md).
Das [Referenzmanifest](billing/manifest.json) definiert fünf feste Formulare.
`service` bleibt ein normales Formular mit CSV-Ausgabe. Für `draft`,
`invoice`, `cancellation` und `payment` ist nur der [Abrechnungsweg](../server/openapi-billing.json)
zugelassen. Die allgemeine Erfassung, Nachträge und der externe Import
dieser vier Formulare sind gesperrt. Kein gleichzeitiges Serienprofil.

Die [Berechnung](../shared/billing.ts) arbeitet mit Ganzzahlen. Der Server
prüft die Positionen auch beim Ausstellen und speichert den endgültigen
Rechnungsstand verschlüsselt. Storno und Zahlungsbewegungen sind eigene
Einträge. Alle Module mit diesem Profil teilen sich einen Nummernkreis.

Bei der [Leistungserfassung 1.0.0](billing/1.0.0.json) ist das Update auf
1.2.0 ein eigener bestätigter Schritt. Weitere Hinweise zu [Rechten und
Altbeständen](../docs/privatabrechnung.md#installation-und-rechte).

## Lokale Dateiausgabe

Das optionale Objekt `output` eines Formulars benennt dessen Pflichtfelder.
Die [Leistungserfassung](billing/manifest.json) verwendet
`{"kind":"csv","quantity":"quantity","price":"amount"}` mit zwei
Ganzzahlfeldern für Menge und Einzelbetrag in Cent. Das Ergebnis enthält
die Einträge dieses Formulars der geöffneten Akte mit einer Summe.
[KIM-Entwürfe](kim/manifest.json) verwendet
`{"kind":"mail","to":"recipient","subject":"subject","body":"body"}` mit
Textfeldern. Es entsteht eine lokale EML-Datei für einen einzigen Eintrag.
Es wird keine Nachricht verschickt. Heruntergeladene Dateien sind im
Klartext lesbar.

## Lokale API

Alle Pfade beginnen mit `/api/v1` und erfordern eine gültige Sitzung.
Der [OpenAPI-Vertrag](../server/openapi-modules.json) und das
[Handbuch zum Modulkatalog](../docs/modulkatalog.md) beschreiben die Prüfung,
den Import und den Archivzugriff.

| Methode und Pfad | Wirkung |
| --- | --- |
| `GET /modules` | Lokalen Katalog mit Manifest, Status und technischer Prüfung `inspection` lesen |
| `POST /modules/preview` | Manifest als JSON oder `{"format":"yaml","source":"…"}` ohne Installation prüfen |
| `POST /modules/preview?inspection=true` | `{manifest, inspection}` mit Herkunft, SHA-256 und eventueller Sperre für den Import prüfen. Nur `manifest` an den Import schicken |
| `POST /modules/import` | Manifest als JSON installieren, Formularrechte registrieren. Die Kennung darf noch nicht belegt sein |
| `GET /modules/:id/history` | Mit `core.audit.read` die 25 letzten lokalen Statusänderungen des Moduls einsehen |
| `POST /modules/:id/upgrade` | Als Praxisleitung einen angebotenen Übergang bestätigen, etwa für Psychotherapie mit `{"from":"1.1.0","version":"1.2.0","confirmed":true}` |
| `GET`, `POST /modules/:id/patients/:patientId/series` | Rollenabhängige Ansicht lesen oder organisatorische Verordnung anlegen |
| `GET /modules/:id/worklist` | Praxisleitung ruft den Leistungsstand aller Serien im Modul ab |
| `GET /modules/:id/quota-board` | [Kontingentliste](../docs/kontingentliste.md) mit `filter`, `offset` und `limit` abrufen |
| `POST /modules/:id/quota-board/search` | Kontingentliste mit Suchwort `q` und optionalen Filtern im JSON-Rumpf lesen |
| `GET`, `PUT /modules/:id/patients/:patientId/quota-drafts/:quotaId/:form` | Eigenen Entwurf für `session` oder `report` lesen, mit `revision` und `values` speichern oder mit `values: null` verwerfen |
| `POST /modules/:id/install` | Geprüftes Manifest und Rechte speichern |
| `POST /modules/:id/activate` | Formulare freigeben |
| `POST /modules/:id/deactivate` | Reguläre Lese- und Schreibzugriffe sperren, Einträge behalten |
| `GET /modules/:id/patients/:patientId/archive?purpose=review` | Ausschließlich als Praxisleitung ein inaktives Modul je Akte lesen. `purpose` ist Pflicht, zulässig sind `review`, `treatment` und `inquiry` |
| `GET /modules/:id/patients/:patientId/entries` | Einträge dieses Moduls für eine Akte lesen |
| `POST /modules/:id/patients/:patientId/entries` | Einen unveränderlichen Eintrag hinzufügen |
| `GET /modules/:id/patients/:patientId/forms/:formId/export` | Ausgabe als `{"text":"…"}`, bei EML zusätzlich `?entry=<UUID>` |

Ein Beispiel für `POST …/entries` ist
`{"formId":"protokoll","values":{"datum":"2026-01-03","text":"Testeintrag"}}`.
Autor und Zeitstempel vergibt der Server. Er protokolliert Moduländerungen
sowie Lese- und Schreibzugriffe auf Akten im Audit-Log.

Die Manifestrechte `entries:read` und `entries:write` gelten nur für eigene
Formulare. Der Browserimport setzt `entries:read` voraus. Für die Akte prüft
die API zusätzlich `core.records.read` und `<modul>.<formular>.read`. Schreiben
erfordert außerdem `core.records.write` und `<modul>.<formular>.write`.
Verweise auf andere Formulare setzen deren Leserecht voraus. Exporte
erfordern zusätzlich `core.export.run`. Die Praxisleitung erhält alle
Formularrechte. Für gewöhnliche Formulare erhält auch die Rolle Behandlung
Zugriff. Ausgenommen sind Kontingentserien, Finanzfunktionen jenseits der
Leistungserfassung und deklarative Formulare mit `"explicitAccess": true`.
Bei diesen Formularen erhalten weitere Rollen erst nach gezielter Vergabe
Zugriff. Abhängige Leserechte vor dem Speichern kontrollieren. Der Zugriff auf PostgreSQL
bleibt beim Server. Module erhalten keinen Zugriff auf fremde Einträge.

## Beispiele ab 1.3

Die [fünf Fachmodule](../docs/fachmodule.md) zeigen das optionale Merkmal
`explicitAccess` ohne spezielle Laufzeit. Es ist bei einfachen deklarativen
Formularen zulässig, für Serien-, Kontingent- und Rechnungsverträge gelten
eigene Regeln. Der [Entwurfsassistent](../docs/entwurfsassistent.md) setzt es
für neue Formulare. Die [Heilmittelprüfung](../docs/heilmittel.md) braucht
zusätzlich die aktivierte Physiotherapie 1.1.0. Nur die zum Katalog passende
Fassung darf die gesonderten Prüfbefehle verwenden. Der Server liest die
erforderlichen Formulare mit den Rechten der angemeldeten Person.

## Angaben für den Katalog

Für neue Module das optionale Objekt `publication` ergänzen. Das
[Gesprächsprotokoll](gespraech/manifest.json) enthält ein vollständiges
Beispiel. Die Quelle hat bis zu 100 Zeichen. Eine einzelne Lizenzkennung
umfasst bis zu 100 Buchstaben, Ziffern und die Zeichen Punkt, Plus und
Bindestrich. Der Verlauf enthält 1 bis 50 Fassungen mit höchstens 500 Zeichen
je Zusammenfassung. Die aktuelle Version steht an erster Stelle, frühere
Versionen folgen streng absteigend. Die Lizenzangabe ist eine Erklärung des
Herausgebers. Felder für den Installationsweg oder ein selbst ausgestelltes
Prüfergebnis sind unzulässig.

```json
{
  "publication": {
    "source": "OpenHealth · modules/gespraech/manifest.json",
    "license": "AGPL-3.0-only",
    "changes": [
      {"version": "1.0.0", "summary": "Gespräch und Vereinbarungen mit Datum festhalten."}
    ]
  }
}
```

## Versionen und Grenzen

Abhängigkeiten haben die Form `{"id":"basis","version":"1.0.0"}`. Die
angegebene Version muss vor der Installation installiert und vor der
Aktivierung aktiv sein. Vor dem Abschalten einer Abhängigkeit müssen
deren aktive Nutzer deaktiviert werden. Die Installation speichert eine
Kopie des Manifests in PostgreSQL. Änderungen an der Quelldatei beeinflussen
bereits installierte Formulare daher auch nach einem Neustart nicht.
Die Standardrollen werden beim Start mit den aktuellen Regeln abgeglichen. Für die Entwicklung eignet sich eine eigene Testdatenbank.

Für die Psychotherapie ist nach Sicherung und Rechteprüfung der
[direkte Wechsel auf 1.2.0](../docs/psychotherapie.md#modulupdate-auf-120)
von [1.0.0](psychotherapy/1.0.0.json) oder [1.1.0](psychotherapy/1.1.0.json)
möglich. Verweise und Mengen bleiben erhalten. Nur Sitzungen ohne
Mengenangabe zählen pauschal als eine Einheit. Ältere Kontingente ohne
Antragsbezug erscheinen als separate Altserien. Ein Programmupdate allein
ersetzt das installierte Manifest nicht.

Für Physiotherapie liefert der Katalog bei Übereinstimmung mit dem
[Originalmanifest 1.0.0](physiotherapy/1.0.0.json) das Feld `upgrade`.
Nur ein geprüfter additiver Wechsel nach einer Sicherung ist vorgesehen.
Installierte Abhängigkeiten blockieren ihn. Die API aktualisiert das Manifest
und die Rechte gemeinsam und protokolliert die Freigabe. Frühere Einträge
bleiben unverändert. Titel aus der alten Version sind in der Planungsansicht
maskiert. Für frühere Sitzungen sind Termin und Nachweis einzeln abzugleichen.

Die aktuelle Laufzeit verarbeitet deklarative Formulare der API-Version 1.
`wasm` und `container` sind als Modultypen im Katalog vorgesehen. Die
Installation solcher Module ist gesperrt. Der Server liest ausschließlich
lokale Manifeste und führt keinen Erweiterungscode aus. Das separate
[Community-Labor](../docs/community.md) prüft Verzeichnissignaturen,
Rückrufe und eine begrenzte Wasm-Funktion. Die [OCR](../docs/suche.md)
ist ein einzeln eingerichteter Dienst. Allgemeine Paketupdates und frei
definierbare Datenmigrationen sind offen.
Bei der Ersteinrichtung mit `SEED_DEMO=true` installiert und aktiviert
die Demo die in [demo.json](./demo.json) angegebenen Module der Reihe nach.
