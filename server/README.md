# REST-API v1

Der modulare Monolith bedient Weboberfläche und API auf demselben Host.
Alle Pfade dieser Übersicht beginnen mit `/api/v1`. Das Standardformat ist
JSON. Dokumente und Audio verwenden binäre Übertragungen. Die [gemeinsamen TypeScript-Typen](../shared/types.ts) beschreiben
die Antworten und Schreibfelder. Die API weist unbekannte Schreibfelder
im Kern zurück. Bei Stammdaten und Terminen muss neben mindestens einem
geänderten Feld die gelesene `revision` mitgesendet werden.

Die OpenAPI-Teilverträge der Pilotfassung (Stand je Vertrag) beschreiben
[Stammdaten, Akte, Vertretung, Termine und Modulupdates](openapi-pilot.json),
[Terminplanung](openapi-calendar.json), [Serien und Nachweise](openapi-series.json),
[Platzvergabe und Pflege von Gruppenmodulen](openapi-reservations.json),
[Signierte Kopien für die persönliche Mappe](openapi-portfolio.json),
[Terminfragen, Antworten und Gesprächsnotizen](openapi-network.json),
[Terminwünsche, Umbuchungen und Übergabe an Home](openapi-household.json),
[Modulkatalog und Archiv](openapi-modules.json), [Privatabrechnung](openapi-billing.json), [Kontingente und Entwürfe](openapi-quota.json), [Behandlungsteam](openapi-team.json), [Heilmittel und Entwürfe](openapi-lab.json), [Muster 13](openapi-hmv.json), [Dokumente, Aktensuche und Texterkennung](openapi-documents.json)
und [Protokoll](openapi-audit.json). Vor dem Wechsel die Clients gemeinsam
aktualisieren. Ab Schema 10 verbinden `seriesId` und `replacesId` die
Buchung mit einer Serie bzw. einer Absage. Ein Wartelistenwunsch wird mit
`waitlistId` bei erfolgreicher Einzelbuchung eingelöst. Der Kalender lässt
Absagen aus, der Verlauf der Person enthält sie. Dokumentierte Termine
tragen `locked: true`. Beim Aktualisieren einer Installation das
[Modulupdate](../modules/README.md#versionen-und-grenzen) getrennt prüfen.

## Laborerweiterungen ab Schema 17

Die internen Funktionen benötigen die unbeschränkte Praxisleitung und die
jeweiligen Fachrechte. [Funktionsschalter](../docs/it-wechsel.md#umfang-begrenzen)
beim Start festlegen. Alle Pfade tragen das Präfix `/api/v1`.

| Bereich | Endpunkte |
| --- | --- |
| [Wartung](maintenance.ts) | `GET` und `POST /maintenance` mit Revisionsprüfung. `POST /maintenance/preview` und `POST /maintenance/export` für die sitzungsgebundene Diagnosefreigabe. |
| [Marktplatz](marketplace.ts) | `GET /marketplace`, danach `POST /marketplace/{sync,pause,reconcile,install,download}` mit Quellenkennung und geprüftem Stand. |
| [Geräteeingang](devices.ts) | `GET /devices`, `POST /devices` mit dem JSON-Text im Feld `file`, `POST /devices/:id/approve` mit Patient, Fassung und ausdrücklicher Bestätigung. |
| [Patienten-App](patient-app.ts) | Ohne Praxissitzung `GET /patient-app` für das Praxisprofil, `POST /patient-app/proxy` für die Weitergabe und den eingeschränkten Abruf per Code. |
| [Wochenvergleich](planning.ts) | `POST /planning/{compare,prepare,callback}` für den Vergleich, die Auswahl einer Variante und eine nach erneuter Terminprüfung bestätigte Aufgabe. |

## Laborerweiterungen ab Schema 16

Für alle Pfade gilt das Präfix `/api/v1`. Das [Labor](../docs/standortprobe.md)
kennt sechs einzeln abschaltbare Bereiche. `GET /me` liefert bei Bedarf
`user.disabledFeatures`. Für Eingaben sind die strikten Schemata der
verlinkten Router maßgeblich.

| Bereich | Endpunkte |
| --- | --- |
| [Terminportal](portal.ts) | Ohne Praxissitzung `GET /portal/slots` und `POST /portal/{requests,wishes,status,respond,move,appointment}`. Empfang unter `/portal-staff` mit Zeitfenstern und Entscheidungen je Anfrage. [Terminabgleich](../docs/terminabgleich.md) über `GET /portal-staff/bookings` und `POST /portal-staff/requests/:id/move`. |
| [Übungen und Sprache](exercises.ts) | `GET` und `POST` auf `/modules/physiotherapy/patients/:patientId/series/:seriesId/exercises` und dem benachbarten Pfad `voice`. Ohne Praxissitzung nur `POST /exercises/access` mit Freigabecode. |
| [Hausbesuche](visits.ts) | `GET /visits?date=YYYY-MM-DD` und `POST /visits/:id/{travel,prepare,review,resume,rebase,apply,discard}` mit Terminbezug und Prüfkennung. |
| [Standorte](sites.ts) | `GET /practice` und `PUT /practice` mit optionalen `travelMinutes` und `locations[].staffIds`. `POST /appointments/suggest` prüft Patient, Fachkraft, Raum und Uhrzeiten. |
| [Berichtsübergabe](handover.ts) | `GET /patients/:patientId/handover`, `POST` auf die Unterpfade `preview` und `commit`. Die Bestätigung bezieht sich auf die in der Sitzung geprüfte Fassung. |

## Laborerweiterungen ab Schema 15

| Funktion | Endpunkte unter `/api/v1` |
| --- | --- |
| [Tagesliste](../docs/praxistag.md) | `GET /today`, erneute Einzelprüfung über `GET /today/:source/:id`. Fehlende Quellen stehen in `failed`. |
| [Absagen](../docs/kalender.md) | `GET /waitlist/openings` und `GET /waitlist/openings/:id`, danach `POST` mit Suffix `/callback` oder `/book`. |
| [Dokumenteneingang](../docs/dokumente.md) | `POST /patients/:id/documents/intake` vor der Ablage. Die Dokumentprüfung bleibt separat. |
| [Schreibassistenz](../docs/ai.md) | `POST /patients/:id/ai/report` sowie `POST /patients/:id/ai/report/accept` für die geprüfte Passage. |
| [Community](../docs/community.md) | `GET /modules/community` und `POST /modules/community/install`. Die bestehende Aktivierung bleibt ein eigener Schritt. |
| [Übersicht](../docs/praxisuebersicht.md) | `GET /practice/overview`. Der Finanzteil benötigt zusätzliche Rechte. |
| [Praxisprofile](../docs/praxisprofile.md) | `GET /profiles` und `POST /profiles/export`, `/profiles/preview`, `/profiles/commit`. |
| [Tablet am Empfang](../docs/tabletaufnahme.md) | `POST /patients/:patientId/tablet` erstellt eine Übergabe. `GET` und `DELETE` mit Suffix `/:id` prüfen oder beenden sie. `GET /:id/status` am selben Pfad liefert die Restzeit. `POST /:id/apply` setzt die explizite Feldauswahl, aktuelle Revision und Bestätigung voraus. |
| Tablet ohne Praxissitzung | `POST /tablet/start` mit Einmalcode, anschließend `POST` an `/tablet/status`, `/tablet/submit` oder `/tablet/cancel` mit Ticket im JSON-Body. Kein Aktenabruf. |

## Frühere API-Änderungen

Ab Schema 9 entfällt der direkte Download mit
`GET /patients/:id/archive`. Für die Ausgabe zuerst die Vorschau per
POST abrufen und danach den geprüften Stand ausdrücklich bestätigen.
Alle Dokumente einschließlich des Altbestands benötigen eine Freigabe.
Die bisherige unbeschränkte Patientenliste und Änderungen ohne Revision
entfallen mit Schema 8. Für künftige stabile Verträge sind additive Felder
innerhalb derselben Hauptversion vorgesehen. Inkompatible Änderungen
erhalten eine neue Pfadversion mit Migrationshinweis und veröffentlichtem
Ablösetermin für die bisherige Version.

## Zusätzliche Laborfunktionen ab 1.3

- `POST /record-search` sucht auf den aktuell zugänglichen Quellen. Ein leeres Ergebnis mit `next` hat weitere Abschnitte. Cursor an dieselbe Sitzung, Suchanfrage und Bereichsauswahl binden. [Grenzen und OCR](../docs/suche.md) sowie [Dokumentbereiche](../docs/vertrauliche-dokumente.md).
- `POST /ai/blueprint` entwirft eine Regel oder ein Formular. Die getrennte Vorschau und Bestätigung im Editor bleiben erforderlich. [Beschreibung und Rechte](../docs/entwurfsassistent.md).
- `/modules/hmv` dient der [ärztlichen Testverordnung](../docs/heilmittelverordnung-praxis.md) im Demobetrieb. Lesestand, idempotente Aktionen mit Revision, PDF, Statistik und CSV sind im [Teilvertrag](openapi-hmv.json) beschrieben.
- `GET` und `POST /modules/remedies/patients/{patientId}/review` betreffen ausschließlich den lokalen [Heilmittelprüflauf](../docs/heilmittel.md). Für erneute Anfragen denselben Idempotenzschlüssel verwenden. Der generische Leseweg liefert keinen Testdatensatz.
- Nach Änderung der Eingaben `node --import tsx scripts/lab-contract.mjs` ausführen und die Antwortbeschreibungen gegen die gemeinsamen Typen prüfen. [Vertragstest](roadmap.test.ts).

## Kontingente und Entwürfe ab Schema 14

- `GET /modules/:id/quota-board` liefert die [Arbeitsliste](../docs/kontingentliste.md).
  Für die Suche `POST /modules/:id/quota-board/search` verwenden. Der
  Server bestimmt den sichtbaren Personenkreis und die erlaubten Filter.
- `GET /modules/:id/patients/:patientId/quota-drafts/:quotaId/:form`
  liest den persönlichen [Entwurf](../docs/modulentwuerfe.md) zu
  `session` oder `report`. `PUT` mit `{revision,values}` speichert Eingaben als
  Zeichenketten. `values:null` verwirft den Entwurf und erhöht die Revision.
  Unbekannte Felder und Fremdverweise sind unzulässig.
- Beim Speichern über `POST /modules/:id/patients/:patientId/entries`
  zusätzlich zu `formId` und `values` die aktuelle `draftRevision` angeben.
  Datum, Einheiten, numerische und optionale Felder nach Manifest übertragen,
  einschließlich `values.quota`. Der Server prüft den Serienstand und entfernt
  den passenden eigenen Entwurf in derselben Transaktion. Ohne
  `draftRevision` bleibt ein vorhandener Entwurf unangetastet.
- Pro Änderung einen frischen `Idempotency-Key` verwenden. Bei abgerissener
  Antwort identischen Inhalt und Schlüssel erneut senden. Nach HTTP 409
  zuerst den aktuellen Stand abrufen und die Eingaben abgleichen.

## Aufgabenregeln ab Schema 13

[Workflow-Vertrag](../shared/practice.ts) · [Anleitung](../docs/workflows.md)

Im Regelbereich gelten die Berechtigung `core.workflows.manage` und das
Leserecht zum Auslöser. `POST /workflows/preview` nimmt `{rule,actorId}`
ohne Fallangaben entgegen. `GET /workflows/:id/history` liefert die
technischen Fassungen. Die Praxisleitung kann über `GET /workflows/issues`
ungeklärte Zuweisungen prüfen. Beim Ändern den gelesenen Stand `revision`
und bei der Übergabe die jeweilige Aufgabenversion mitgeben.

## Pilotsimulation ab Schema 12

[Vertrag](../shared/pilot.ts) · [Prüfregister](../shared/pilot-register.ts) ·
[Ablauf und Grenzen](../docs/pilotbetrieb.md)

- `GET /pilots` liefert die jüngsten 50 Durchläufe, Konten, Generalproben,
  offene Punkte und den laufenden oder jüngsten Plan. `?id=` wählt einen
  bestimmten Plan aus.
- `POST /pilots` erwartet `{synthetic:true,plan}`. Mit `PATCH /pilots/:id`
  folgen jeweils `revision` und ein [Änderungsauftrag](../server/pilot-validation.ts).
  Antworten enthalten den gespeicherten Stand. Änderungen am Entwurf setzen
  die aktuelle Nachweisliste zurück. Der Verlauf bleibt erhalten.
- `GET /pilots/status` liefert für Beteiligte die Kennung, Revision, Phase
  und Sicherungsfrist oder `null`. `POST /pilots/:id/stop` mit
  `{reason,note}` ist für Teammitglieder auch ohne die neueste Revision
  verfügbar. Eine Vorgangskennung pro Vorfall verwenden. Die gesonderte
  Rückmeldung umfasst nur Kennung, Phase und Revision.
- `POST /pilots/:id/report` mit `{revision}` liefert
  `openhealth-pilot-v1` mit `testOnly:true`. Diese Ausgabe enthält die
  Geschichte des gewählten Durchlaufs und dessen noch offene Abgleiche.
- Bei gewähltem Durchlauf enthalten Abfrage und Bericht die [Abschlussprüfung](../shared/acceptance.ts)
  unter `assessment` mit `productionAllowed:false`. Die Anwendung ermittelt
  `observation` für gestartete Durchläufe und hält sie beim Abschluss fest.
  Frühere abgeschlossene Pläne ohne Messung liefern dafür `null`.
- Nach Abschluss akzeptiert `PATCH /pilots/:id` ausschließlich
  `{revision,kind:"attest",value}`. Für `value` gilt der [Prüfvertrag](pilot-validation.ts).
  Frühere Fassungen bleiben als Ereignisse erhalten. Der jüngste Stand je
  Prüfthema gilt. Zeitziele, Zählwerte und Freigabe sind keine Schreibfelder.
  [Kriterien und Beispiel](../docs/abschlusspruefung.md).

Die übrigen Pilotaufrufe sind der Praxisleitung vorbehalten. Für
Schreibzugriffe und Berichte einen `Idempotency-Key` je Vorgang verwenden.
Bei HTTP 409 den aktuellen Stand neu prüfen. Bei HTTP 423 ist der Vorgang
gesperrt. Abgleich und Ersatzverfahren mit der Leitung klären. Neue
fachliche Schreibwege müssen die [Prüfung des Pilotumfangs](pilot-guard.ts)
und ihre Folgeänderungen innerhalb der Transaktion berücksichtigen.

## Generalprobe ab Schema 11

- `GET /desk` liest den Arbeitsbereich, mit `?ownerId=` eine zulässige
  Übergabe. `PUT /desk/settings` speichert die eigenen Filter und
  `POST /desk/handover` überträgt ausgewählte Aufgaben mit Versionsprüfung.
  Siehe [Arbeitsbereiche](../docs/arbeitsbereich.md).
- `GET /desk/overview` liefert für die [Startseite](../shared/desk.ts)
  den Praxistag, den persönlichen Arbeitsbereich und die eigenen offenen
  Aufgaben nach Fälligkeit. Mit Kalenderrecht enthält die Antwort auch die
  sichtbaren Termine des Tages einschließlich abgeschlossener Termine.
  Abgesagte Termine, Notizen und Übergabedaten bleiben ausgenommen.
  Die Abfrage erfordert `core.patients.read` und akzeptiert keine Parameter.
- `GET /imports/example` liefert die synthetische Referenzdatei.
  `POST /imports/preview` prüft `{data}` und nimmt die Testschreibvorgänge
  zurück. `POST /imports/commit` erhält denselben Stand und das Prüftoken
  als `{data,token,confirmed:true}`. Siehe [Umzug](../docs/umzug.md).
- `GET /exit` liefert nur das Inventar. Die separate lokale Ausgabe und
  Prüfung beschreibt der [Ausstieg](../docs/ausstieg.md).
- `GET /rehearsals` liefert die jüngsten 50 Läufe und den gewählten
  (`?id=`) oder neuesten Lauf. `POST /rehearsals` legt mit
  `{synthetic:true,profile}` eine Probe an. `PATCH /rehearsals/:id`
  erfasst jeweils eine Änderung. `POST /rehearsals/:id/report` erzeugt
  den Stand samt offenen Punkten. [Prüfkatalog](../shared/rehearsal.ts)
  und [Anleitung](../docs/generalprobe.md) beschreiben die Auswertung.

Für den optionalen [Praxisablauf](../docs/praxisablauf.md) akzeptiert
`PATCH /rehearsals/:id` zusätzliche Änderungen mit aktueller `revision`.

- `kind: "prepare"` mit `value: {device, observer, synthetic:true}` erzeugt eine
  neue Testakte und Kontrollserie. Geräte sind `desktop` und `tablet`. Pro
  Lauf nur ein Fall je Gerät und Prüfkürzel. Keine übergebene Patientenkennung.
- `kind: "review"` mit `value: {device, hash, minutes, actions, independent:true, confirmed:true}`
  bestätigt den Stand aus `run.cases[].live.hash`. Bei offenen Kriterien oder
  verändertem Stand folgt HTTP 409. Nach dem Neuladen die Abweichung prüfen.
- `kind: "finding"` kann `value.observed` mit `device`, [`step`](../shared/workshop.ts),
  `occurrences` und `expected` enthalten. Die Beobachtung bleibt beim Nachtest
  erhalten. Das Protokoll enthält Prüfergebnisse und Verweise, keine klinischen Texte
  aus den untersuchten Sitzungen. Freitext nur mit synthetischen Angaben füllen.

Umzug, Inventar und Generalprobe sind der Praxisleitung vorbehalten.
Für Änderungen die Sitzung, den CSRF-Schutz und einen eigenen
`Idempotency-Key` je Vorgang verwenden. Ein Wiederholungsversuch mit
identischer Nutzlast behält seinen Schlüssel.

## Sitzung

| Methode und Pfad | Verhalten |
| --- | --- |
| `GET /health` | Prüft die Datenbankverbindung und liefert bei Erfolg `{"ok":true}`. |
| `GET /me` | Liefert `user` oder `null`, `idleSeconds`, `accountUrl` und bei Anmeldung `sessionId`, `idleUntil`, `expiresAt`. Die Praxisleitung erhält zusätzlich `adminUrl`. `catalogRevision` signalisiert, wann die Modulliste zu erneuern ist. |
| `GET /auth/login` | Beginnt die Anmeldung bei Keycloak mit OpenID Connect, Authorization Code und PKCE S256. |
| `GET /auth/callback` | Tauscht den einmaligen Code serverseitig ein und leitet zur Anwendung zurück. |
| `POST /activity` | Verlängert nach einer Eingabe die Inaktivitätsfrist bis maximal zum Sitzungsende. Antwort 204. |
| `POST /lock` | Beendet die lokale Sitzung und fordert die Abmeldung bei Keycloak an. Antwort 204. |
| `POST /logout` | Beendet die Sitzung und liefert `{logoutUrl}` als Ziel für den Browser. |
| `POST /auth/backchannel-logout` | Nimmt ein signiertes `logout_token` als URL-kodierte Formulardaten von Keycloak entgegen. |

Die Anmeldung verwendet einen in der Datenbank hinterlegten, einmaligen
Vorgang mit zehn Minuten Laufzeit. Ein separates HttpOnly-Cookie mit
`SameSite=Lax` bindet den Callback an den Browser. Die API verifiziert
State, Nonce, ID-Token-Signatur, Ziel und Aussteller. Das aktive lokale Konto
wird über Aussteller und Keycloak-ID ermittelt. Eine Anmeldung legt kein Konto an. Die REST-API bietet
keinen Kennwort-Login.

Die Sitzung endet nach höchstens acht Stunden und standardmäßig nach fünf
Minuten Inaktivität. Nur `POST /activity` verlängert die Inaktivitätsfrist.
Das Sitzungscookie hat die Attribute `HttpOnly`, `SameSite=Strict` und
`Path=/api/v1`. Für HTTPS-Adressen erhalten beide Cookies `Secure`.
Die Datenbank enthält einen SHA-256-Hash des Sitzungsschlüssels und einen
mit AES-256-GCM verschlüsselten Refresh-Token. Die API prüft bei Zugriffen
nach 60 Sekunden erneut, ob die Keycloak-Sitzung gültig ist. Scheitert
die Prüfung, endet die Sitzung. Der Bearer-Token bleibt auf dem Server.

Alle geschützten Endpunkte einschließlich Aktivität, Sperre und Abmeldung
benötigen zusätzlich zum Sitzungscookie den Header `X-OpenHealth-Session`
mit der beim Öffnen erhaltenen `sessionId`. Die ID ist kein Zugangsschlüssel.
Sie verhindert, dass ein alter Tab nach dem Benutzerwechsel im Namen des
nächsten Teammitglieds schreibt. Eine abweichende oder fehlende ID führt zu 401.

## Zugriff mit gültiger Sitzung

Die [Rechtematrix](access.ts) beschreibt die Voraussetzungen jedes Rechts.
Alle zugewiesenen Rollen wirken additiv. Bei der Prüfung entscheidet die
aktuelle Zuordnung in PostgreSQL. Die alte Eigenschaft `role` dient der
Kompatibilität. Die folgenden Rechte sind jeweils inklusive ihrer Voraussetzungen
zu verstehen.

| Methode und Pfad | Funktion | Berechtigung |
| --- | --- | --- |
| `GET /users` | Aktives Team, weitere Felder und deaktivierte Konten für die Kontoverwaltung | Gültige Sitzung |
| `POST /users`, `PATCH /users/:id`, `POST /users/:id/reset-password` | Person anlegen, bearbeiten oder verwaltetes Startkennwort zurücksetzen | `core.users.manage` im Rahmen der eigenen Rechte |
| `GET /roles` | Rollen und Katalog der Rechte | `core.users.manage` oder `core.roles.manage` |
| `POST /roles`, `PATCH` und `DELETE /roles/:id` | Eigene Rollen verwalten | `core.roles.manage` im Rahmen der eigenen Rechte |
| `GET /credentials` | Eigene Anmeldemittel ohne Geheimnisse | Gültige Sitzung, Verwaltungsclient |
| `GET /sessions`, `DELETE /sessions/:id` | Sitzungen anzeigen und andere Sitzungen beenden | Eigene Sitzungen, für fremde zusätzlich `core.sessions.manage` |
| `POST /users/:id/logout` | Sitzungen eines Teammitglieds beenden | `core.sessions.manage` |
| `GET /practice`, `PUT /practice` | Praxis, Öffnungszeiten, Räume und Aktenvorlagen | Lesen mit Sitzung, Schreiben mit `core.practice.manage` |
| `GET /patients`, `POST /patients/search`, `POST /patients/lookup` | Kurzliste, Suche und Auflösung bekannter Kennungen | `core.patients.read` |
| `GET /patients/:id` | Vollständige Stammdaten und Revision einer Person | `core.patients.read` |
| `POST /patients`, `PATCH /patients/:id` | Stammdaten anlegen oder ändern | `core.patients.write` |
| `GET` und `POST /patients/:id/links`, `DELETE …/links/:linkId` | Akten begründet verknüpfen, Zuordnungen prüfen und aufheben | Praxisleitung |
| `GET` und `PUT /coverage/:userId`, `POST …/grants`, `DELETE …/grants/:id` | [Vertretungsmodus und Freigabezeiträume](../docs/vertretung.md) | Praxisleitung |
| `GET /treatment`, `GET` und `PUT /treatment/:userId` | Ausstehende Prüfungen und [Behandlungsteam](../docs/behandlungsteam.md) verwalten | Praxisleitung |
| `POST …/assignments` oder `…/exceptions`, jeweils `DELETE …/:id`, `PUT …/exceptions/:id/review` | Personenzuordnung, begründete Ausnahme, Entzug und Nachprüfung unter `/treatment/:userId` | Praxisleitung |
| `GET` und `POST /patients/:id/entries` | Akteneinträge lesen und ergänzen | `core.records.read` bzw. `core.records.write` |
| `GET` und `POST /patients/:id/amendments` | Begründete Berichtigung oder Nachtrag am Original | Akten- und ggf. Formularlese- bzw. Schreibrecht |
| `POST /patients/:id/archive/review`, `POST /patients/:id/archive` | [Aktenkopie](../docs/aktenkopie.md) prüfen und vollständig oder gekürzt als ZIP herunterladen | Export und Leserechte für Stammdaten, Akte, Dokumente, Kalender und verwendete Formulare |
| `GET` und `PUT /patients/:id/draft` | Eigener Entwurf mit Versionsprüfung | `core.records.write` |
| `GET /patients/:id/documents`, `GET …/documents/:documentId` und `GET …/preview` | Dokumentliste, Download und Vorschau freigegebener Versionen | `core.documents.read` |
| `POST /patients/:id/documents`, `POST …/documents/:documentId/review` | [Quarantäne, Versionen und Prüfentscheidung](../docs/dokumente.md) | `core.documents.write` |
| `GET …/documents/:documentId/history`, `POST …/documents/:documentId/reassign` | Entscheidungsverlauf lesen und Version neu zuordnen | Praxisleitung |
| `GET /ai`, `POST /patients/:id/ai/draft`, `POST …/ai/transcribe` | Konfigurierte lokale Dienste und Vorschläge | `core.ai.use` |
| `GET /patients/:id/appointments`, `GET /appointments?from=2026-03-16&to=2026-03-22` | Verlauf einschließlich Absagen bzw. Kalender ohne Absagen inkl. beider Kalendertage | `core.calendar.read` |
| `POST /appointments`, `PATCH` und `DELETE /appointments/:id` | Termine anlegen, ändern oder löschen | `core.calendar.manage` |
| `POST /appointments/repeat`, `POST /appointments/:id/cancel` | Terminfolge anlegen oder einen Termin mit Grund und Revision absagen | `core.calendar.manage`, bei Serien auch `<modul>.series.schedule` |
| `GET`, `POST /appointments/absences`, `DELETE …/absences/:id` | Abwesenheiten prüfen und verwalten | siehe [Kalendervertrag](openapi-calendar.json) |
| `GET`, `POST /appointments/waitlist`, `DELETE …/waitlist/:id` | Terminwünsche lesen, aufnehmen oder entfernen | siehe [Kalendervertrag](openapi-calendar.json) |
| `GET /workflows`, `PUT /workflows/new`, `PUT` und `DELETE /workflows/:id` | Aufgabenregeln verwalten | `core.workflows.manage`, beim Speichern auch das Recht für den Auslöser |
| `GET /tasks`, `PATCH /tasks/:id` | Eigene Aufgaben auflisten und Status ändern | `core.patients.read` und Leserecht für das Ereignis |
| `GET /audit`, `POST /audit/search`, `POST /audit/check` | [Protokoll](../docs/protokoll.md) filtern und blättern (bis 200 je Seite), Integrität prüfen | `core.audit.read`, für Personenbezug zusätzlich `core.patients.read` |

Die [Modul-API](../modules/README.md#lokale-api) prüft zusätzlich den
Aktivierungszustand und die freigegebenen Formularrechte. Der
[Stammdatenaustausch](../docs/exchange.md) beschreibt FHIR und GDT.

- Für ein neues Konto `name`, `email` und `roles` als Liste von Rollen-IDs
  senden. Der frühere Aufruf mit einer Standardrolle in `role` bleibt gültig.
  `provision: true` erzeugt einen [Keycloak-Zugang](../docs/keycloak.md)
  mit einmalig übermitteltem `temporaryPassword`. Alternativ kann die
  Praxisleitung eine vorhandene `keycloakId` einmalig zuordnen. Ohne
  Zuordnung ist keine Anmeldung möglich. `PATCH` erlaubt zusätzlich `active`.
  Änderungen an Rollen oder Aktivstatus beenden betroffene Sitzungen.
- Bei Patienten sind `firstName`, `lastName` und `birthDate`
  (`JJJJ-MM-TT`) Pflicht. Akteneinträge enthalten `title` und `content`.
  Akteneinträge und persönliche Entwürfe können mit `treatedAt` den
  Behandlungszeitpunkt in ISO 8601 mit Zeitzone festhalten. Korrekturen
  verweisen über `entryId` auf das Original.
- Termine benötigen `patientId`, `userId`, `type`, `date`, `start` und
  `end`. Die Uhrzeit gilt in der Praxis am selben Tag, im Format `HH:mm`.
  Für dieselbe Behandlungsperson, dieselbe Patientin oder denselben
  Patienten oder denselben benannten Raum dürfen sich Termine nicht
  überschneiden. Direkt aufeinanderfolgende Termine sind zulässig.
  Die Terminnotiz ist auch für den Empfang sichtbar.

Bei erfolgreicher Erstellung eines Datensatzes liefert die API Status
201. Fehlerantworten enthalten `{"error":"…"}`. Ungültige Eingaben führen
zu 400, fehlende Sitzungen zu 401, fehlende Rechte zu 403, Konflikte zu
409 und zu viele Anmeldeversuche zu 429. JSON-Anfragen benötigen
`Content-Type: application/json` und dürfen maximal 256 KiB groß sein.
Für Dokumente und WAV-Diktate maximal 10 MiB binär mit
`Content-Type: application/octet-stream` senden. Den Dokumentnamen mit
`encodeURIComponent` kodiert als `X-OpenHealth-Filename` übertragen.

## Patientenliste und Suche

Für die Oberfläche `POST /patients/search` mit einem JSON-Objekt wie
`{"q":"Müller 01.02.1999","offset":0,"limit":30}` verwenden. Der
Suchtext bleibt damit außerhalb der URL. Die Antwort enthält `items`,
`offset` und die Zahl der berechtigten Treffer `total`. Ein Element
enthält genau `id`, `firstName`, `lastName` und `birthDate`. Die Sortierung
erfolgt nach absteigender GDT-Nummer. Beim Blättern können zwischenzeitliche
Neuanlagen die Seiten verschieben.

- Suchtext optional, maximal 120 Zeichen. Wortanfänge aus Namen, Telefon,
  E-Mail und Geburtsdatum in ISO- oder deutscher Schreibweise. Bei Namen
  mehrere durch Leerzeichen getrennte Begriffe kombinieren.
- `offset` ab 0 bis 10.000.000. `limit` von 1 bis 50, Standardwert 50.
  `GET /patients` akzeptiert dieselben Parameter in der URL und liefert
  ein Array mit der Gesamtzahl im Header `X-Total-Count`.
- `POST /patients/lookup` mit `{"ids":[…]}` löst bis zu 200 bekannte UUIDs
  für Kalender und Aufgaben auf. Die Antwort ist ein Array der sichtbaren
  Kurzdatensätze ohne garantierte Reihenfolge. Über die Kennung zuordnen.
- Konten mit `coverageOnly` oder `teamOnly` sehen in allen drei Antworten einschließlich Zählern
  nur freigegebene Personen. Direktzugriff auf eine fremde Person ergibt 404.

## Konflikte und Wiederholung

`PATCH /patients/:id` und `PATCH /appointments/:id` erwarten etwa
`{"revision":1,"phone":"123"}` bzw. `{"revision":1,"room":"Nord"}`.
`DELETE /appointments/:id?revision=1` prüft ebenfalls die Revision. Ohne
positive Revisionsnummer folgt 400. Ein veralteter Stand liefert 409 mit
`error` und dem lesbaren aktuellen Objekt `current`. Eingaben vergleichen,
Entscheidung einholen und mit neuer Vorgangskennung und aktueller Revision
senden. Bei erfolgreicher Änderung erhöht sich die Revision um eins.
Bei einer möglichen Dublette enthält `current` stattdessen
`kind: "duplicates"`, die sichtbaren Treffer, deren Gesamtzahl und ein
`token`. Nach Prüfung nur für eine tatsächlich andere Person den Wert als
`duplicateToken` erneut senden. Andere 409-Antworten wie eine
Doppelbuchung haben kein `current`.

Die Oberfläche verwendet `Idempotency-Key` mit einer zufälligen UUID je
lokalem Speichervorgang bei Stammdaten, Kalender, Einträgen, Entwürfen,
Dokumenten, Berichtigungen, Modulformularen, Einstellungen der Praxis,
Aufgabenregeln, Aufgabenstatus, Aktenverknüpfungen, Behandlungsteam und Vertretung. [writeOnce](operations.ts)
speichert Mutation, ausgelöste Folgeaufgaben und verschlüsseltes Ergebnis in
derselben Transaktion. Ohne Header gibt es keinen Wiederholungsschutz.

Bei unklarem Ausgang nur mit identischer Methode, URL, Nutzlast inklusive
Feldreihenfolge, Dateiname, Inhaltstyp und Kennung in derselben gültigen
Sitzung wiederholen. Eine geänderte Nutzlast oder andere Sitzung desselben
Kontos mit bereits belegter Kennung führt zu 409. Fristen und Berechtigungen
gelten weiterhin. Die Oberfläche hält die Kennung im Arbeitsspeicher
des Tabs und wiederholt bei einer verlorenen Antwort einmal automatisch.
Nach Seitenneuladen zuerst den Bestand abgleichen. [Aufbewahrung und
Schlüssel](../docs/data-protection.md) beachten. Externe Dienste wie
Keycloak und KI sind von diesem Mechanismus ausgenommen.

## Ereignisse und Grenzen

Die Funktion [audit](helpers.ts) schreibt Änderungen und Aktenzugriffe
in derselben Transaktion wie die jeweilige Aktion in `audit_log`.
Ein Datenbanktrigger legt passende Folgeaufgaben in derselben Transaktion an.
Nach dem Commit erhalten interne PostgreSQL-Listener auf dem Kanal
`openhealth_events` die Ereigniskennung und Aktion, etwa
`{"id":42,"action":"appointment.created"}`. Der Kanal enthält keine
Freitexte und dient der Benachrichtigung verbundener Listener.
Vertrauenswürdige lokale Empfänger können versäumte Ereignisse mit
[`deliverLocalBatch`](events.ts) in der Reihenfolge der abgeschlossenen
Transaktionen nachholen. Wirkung und Leseposition müssen in derselben
lokalen Datenbanktransaktion gespeichert werden.
Community-Module erhalten keinen Datenbankzugang. Das Protokoll speichert
keine früheren Feldwerte. Listen der Stammdaten und Termine werden ohne
einzelne Leseprotokolle ausgeliefert.

## Integrationstests

In einer eigenen PostgreSQL-Testdatenbank benötigt die Testrolle das
Recht, Schemas anzulegen. Jeder Test erstellt ein eigenes Schema und
entfernt es anschließend. Ohne `TEST_DATABASE_URL` überspringt der
Testläufer die Datenbanktests.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test npm test
```

Für die Freigabe mit gesetzter Testdatenbank `npm run test:release` ausführen.
Fehlende oder übersprungene Prüfungen führen zum Abbruch. Der
[vollständige Prüflauf](../docs/freigabe.md) verwendet eine eigene Datenbank.
