# Behandlungsteam und Ausnahmezugriff

Der Probeaufbau umfasst eine Physiotherapiepraxis an einem Standort. Zur
Erprobung nur erfundene Daten verwenden. Die Praxisleitung legt fest, welche
Teammitglieder die Akte einer Person öffnen dürfen. Dazu ordnet sie jedem
beteiligten Konto dieselbe Person zu. Ein Kalendereintrag allein genügt
nicht. Eine Zuordnung gilt für die gesamte Patientenakte einschließlich
früherer Einträge, jeweils im Rahmen der Rollen- und Formularrechte.

## Konto einrichten

1. Als Praxisleitung unter **Einstellungen → Team → Neues Mitglied** die
   gewünschten Rollen auswählen, etwa **Behandlung**. Unter
   **Patientenzugriff** die Option **Nur zugeordnete Patienten im
   Behandlungsteam** wählen. Das neu angelegte Konto hat beim ersten
   Anmelden zunächst keinen Patientenzugriff.
2. Bei vorhandenen Konten alle bisherigen Arbeitsplätze sperren. Unter
   **Einstellungen → Behandlungsteam** Name und E-Mail vergleichen und
   **Auf Behandlungsteam beschränken** bestätigen. Bestehende Konten
   behalten bis zu diesem Schritt ihren bisherigen Zugriff.
3. Über **Patient zuordnen** Namen und Geburtsdatum vergleichen, Zielperson
   auswählen und die Zuordnung bestätigen. Sie gilt ab sofort bis zum
   Entzug. Jede weitere Behandlungsperson wird separat zugeordnet.
4. Zum Beenden **Entfernen → Zugriff beenden** wählen. Alle übrigen
   Zuordnungen bleiben bestehen. Ohne Zuordnung oder laufende Ausnahme
   bleibt die Patientenliste dieses Kontos leer.

Für zeitlich geplante Aushilfen gibt es den eigenen Modus
[Vertretung](vertretung.md). Vertretung und Behandlungsteam schließen
einander aus. **Praxisweit freigeben** erlaubt wieder Zugriff auf sämtliche
Patienten gemäß den Rollen. Diese Umstellung verlangt eine ausdrückliche
Entscheidung der Praxisleitung nach Entzug aller Zuordnungen und Kontrolle
aller Ausnahmen. Ein ausscheidendes Teammitglied stattdessen sperren.
Bei bloßer Kontosperre bleiben die bisherigen Zuordnungen gespeichert.
Vor Reaktivierung prüfen und gegebenenfalls entfernen.

## Ausnahme und Kontrolle

Unter **Einstellungen → Behandlungsteam** das eingeschränkte Konto und
**Ausnahme erlauben** wählen. Die Praxisleitung wählt eine einzelne
Person, gibt einen konkreten Anlass ohne Befunde an und legt die Dauer
fest. Der Pilot bietet 1 bis 120 Minuten ab dem Zeitpunkt der Freigabe.
Die Vorgabe von 30 Minuten und die Obergrenze sind technische
Testeinstellungen. Den angemessenen Zeitraum später mit der Praxis
festlegen. Ein Teammitglied kann sich keinen Zugriff selbst erteilen.

Eine aktive Ausnahme kann die Leitung über **Entziehen → Zugriff beenden**
vorzeitig beenden. Nach Entzug oder Ablauf erscheint sie im Bereich
**Ausnahmen zur Prüfung**. Über **Aktualisieren** auch andere Konten
auf offene Prüfungen kontrollieren. Die Anzeige umfasst deaktivierte
Konten mit offenen Prüfungen.

1. Namen, Zeitraum, Anlass und freigebende Person prüfen. Der Dialog
   zeigt die Anzahl der protokollierten Vorgänge dieses Kontos für die
   betreffende Person im Freigabezeitraum. Listenaufrufe und außerhalb
   der Software erfolgte Handlungen können darin fehlen.
2. Im Änderungsprotokoll nach Benutzer, Person und Zeitraum filtern.
   Anlass und Zugriffe mit dem vereinbarten Verfahren abgleichen.
3. Unter **Prüfen** das Ergebnis **Nachvollziehbar** oder **Klärung
   erforderlich** wählen, einen Prüfvermerk erfassen und bestätigen.
   Die Entscheidung bleibt unter **Frühere Zugriffe und Prüfungen**
   erhalten. Folgemaßnahmen separat veranlassen. Der Prüfvermerk
   erzeugt keine automatische Nachricht.
4. Die Kontrolle liegt bei der Praxisleitung. Eine zweite, unabhängige
   prüfende Leitungsperson lässt sich organisatorisch vorsehen. Der
   Pilot erzwingt diese personelle Trennung nicht.

## Technische Grenzen

- Der Modus wird pro Konto aktiviert. Reguläre Konten gelten weiterhin
  praxisweit. Eingeschränkte Konten dürfen keine Stammdaten anlegen
  oder ändern und erhalten keine globalen Verwaltungs- oder
  Protokollrechte. Eine Zuordnung erteilt keine zusätzlichen Rollen.
  Ein vorhandenes Exportrecht wirkt auch bei einer Ausnahme, soweit
  die weiteren Voraussetzungen für die jeweilige Ausgabe vorliegen.
- Eine Änderung der Zugriffsrechte beendet alle OpenHealth-Sitzungen
  des betroffenen Kontos. Die nächste Anmeldung ist längstens bis zum
  frühesten Ausnahmeende gültig. Andere Zuordnungen sind nach erneuter
  Anmeldung wieder verfügbar. Eine abgeschlossene Nachprüfung ändert
  die Zugriffsrechte nicht.
- Der Server prüft jede neue Anfrage anhand des aktiven Kontos, der
  Rollen, der Datenbankzeit und der aktuellen Zuordnungen. Die Webansicht
  prüft eingeschränkte Sitzungen alle fünf Sekunden und beim Zurückkehren
  in einen Tab. Bis zur Prüfung können bereits übertragene Inhalte
  sichtbar bleiben. Für zuvor praxisweite Sitzungen gilt das normale
  Intervall von 60 Sekunden. Ausgaben und Downloads bleiben auf dem Gerät.
- Anlass und Prüfvermerk werden mit dem
  [Datenschlüssel](data-protection.md) verschlüsselt. Verknüpfungen,
  Zeitpunkte und die beteiligten Konten bleiben Datenbankmetadaten.
  Protokolliert werden Vorgangskennungen und Aktionen, keine Freitexte.
- Innerhalb einer Person gibt es noch keine Trennung nach Behandlungsepisode,
  Einrichtung, Standort oder besonderer Vertraulichkeitsstufe. Vor einer
  Übernahme in die Psychotherapie diese Anforderungen separat bewerten.

## Test und Schnittstellen

Die [Integrationstests](../server/team.test.ts) prüfen u. a. zwei gleichnamige
Personen, Aufgaben, Kalender, Direktzugriffe, Entzug, Kontosperre,
Rollenänderung, geschützte Nachprüfung und die Ablaufgrenze einer
OIDC-Sitzung. Sie benötigen eine eigene Testdatenbank.

```sh
TEST_DATABASE_URL=postgresql://localhost/openhealth_test node --import tsx --test server/team.test.ts
```

Die [Browserprobe](../scripts/team-browser.mjs) verwendet dieselben
[Voraussetzungen für Playwright](90-tage.md#erneut-prüfen) wie die
Lastprobe. Der Test meldet zwei Konten über isolierte Testsitzungen an.
Er verwendet keine vorhandenen Praxis- oder Demokonten.

```sh
npm run build
TEST_DATABASE_URL=postgresql://localhost/openhealth_test BROWSER_CHANNEL=chrome node --import tsx --test scripts/team-browser.mjs
```

Am 15. Dezember 2026 war die Probe mit zwei getrennten Chrome-Kontexten
erfolgreich. Die Leitung nutzte eine Ansicht mit 1360 × 850 Pixeln. Das
Behandlungskonto arbeitete mit simulierter Touch-Eingabe bei 820 × 1180
Pixeln. Von zwei gleichnamigen Testpersonen war zuerst nur die zugeordnete
sichtbar, während der Ausnahme waren es beide. Beim Entzug sperrte sich
die geöffnete Akte. Die Leitung dokumentierte die Nachprüfung. Nach erneuter
Anmeldung war wieder nur die dauerhafte Zuordnung sichtbar. Die praktische
Erprobung an zwei physischen Geräten steht aus.

Der [OpenAPI-Teilvertrag](../server/openapi-team.json) ergänzt die
[Sitzungsregeln der REST-API](../server/README.md). Für alle folgenden
Pfade gilt der Präfix `/api/v1`.

| Methode und Pfad | Verhalten |
| --- | --- |
| `POST /users` mit `teamOnly: true` | Ein Konto von Anfang an beschränken. Die allgemeine PATCH-Route akzeptiert keine Modusänderung. |
| `GET /treatment` | Konten mit Zuordnungshistorie und Zahl offener Prüfungen. |
| `GET /treatment/:userId` | Modus, Zuordnungen, Ausnahmen und Prüfvermerke des Kontos. |
| `PUT /treatment/:userId` | Über `teamOnly` den Zugriff beschränken oder die Beschränkung aufheben. |
| `POST /treatment/:userId/assignments` | Über `patientId` eine Person bis zum Entzug zuordnen. |
| `POST /treatment/:userId/exceptions` | Mit `patientId`, `minutes` und `reason` eine befristete Ausnahme erteilen. |
| `DELETE /treatment/:userId/assignments/:id`, `DELETE /treatment/:userId/exceptions/:id` | Zugriff beenden und Historie erhalten. |
| `PUT /treatment/:userId/exceptions/:id/review` | Nach Ablauf oder Entzug einmalig `result` und `note` festhalten. |
