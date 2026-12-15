# IT-Wechsel bei laufender Physiotherapieserie

**OpenHealth 4.0.0-alpha.1 · Schema 17 · Ausschließlich synthetische Daten**

Das neue Team soll den Betrieb aus den übergebenen Unterlagen wiederherstellen können. Der Versuch setzt die [Standortprobe](standortprobe.md) nach der dritten bestätigten Einheit fort. Die bisherige Betreuung ist während der Übung nicht erreichbar. Für eine unabhängige Prüfung die ausführenden Personen, den Gerätebestand und die Ziele vorher festlegen.

## Freitag · Übergeben

1. **Wartung** öffnen, das [Übergabeprotokoll](wartung-uebergabe.md) anlegen und die beiden Zeitziele eintragen. Zu jedem Gerät die Inventarnummer, den Standort und den Verantwortlichen in einer getrennten Liste prüfen. Paketstände, Verträge, Pflegeende, ausstehende Arbeiten, Freigaben und Erreichbarkeit abgleichen.
2. [Softwarepaket und Quellen](releasepaket.md), externe Prüfschlüssel, bisherige und neue Kontenliste sowie den jüngsten Stand der [Modulquellen](marktplatz.md#abgleich-beim-rechnerwechsel) einschließlich lokaler Sperren getrennt prüfen. Zum Start auf einem leeren Rechner sind ein vorbereitetes Linux mit Compose oder das optionale [Installationsmedium](openhealth-os.md) vorgesehen. Für die Wiederherstellung das gesicherte Profil beibehalten.
3. [Schlüsselverwahrung](wiederanlauf.md#1--einrichten-und-schlüssel-trennen) und Lesbarkeit der unabhängigen [zweiten Kopie](tresor.md) mit den zuständigen Personen prüfen. Nur Verweise in das Protokoll eintragen. Freigabedateien, Wiederherstellungsidentitäten, Kennwörter und Paketprüfschlüssel bleiben getrennt.
4. Eine Serie über sechs Einheiten in Nord und Süd bis einschließlich Hausbesuch dokumentieren. Eine Absage, den bestätigten Ersatztermin, die Kontrollserie und drei Nachweise festhalten. In einer zweiten Testakte einen Marktplatzeintrag anlegen. Den abgeschlossenen Sicherungsstand protokollieren. Danach für die Probe den Rückruf in der getrennten Kopie veröffentlichen und einen früheren Technikzugang aus der aktuellen Freigabeliste entfernen.

## Samstag · Ersatzrechner

- Alten Rechner isolieren. Zeit der Unterbrechung festhalten und das Ausfallverfahren beginnen. Paket, Sicherung und unabhängig bestätigte Kontenliste in einem neuen Ziel nach dem [Wiederanlaufverfahren](wiederanlauf.md) verwenden. Keine parallelen schreibenden Installationen betreiben.
- Den Ausfall der normalen Modulquelle simulieren. Der Wiederanlauf markiert jede wiederhergestellte Quelle für einen erneuten Abgleich. Schreiben, Nachträge, Aktivierung und Übernahme bleiben bis zum [Abgleich der getrennten Kopie](marktplatz.md#abgleich-beim-rechnerwechsel) gesperrt. Auch eine unverändert vorliegende normale Quelle hebt diese Sperre nicht auf.
- Die Praxisleitung bestätigt den separat geprüften Stand. Das zurückgerufene Modul bleibt inaktiv. Im Modularchiv mit Anlass und Leserechten den früheren Eintrag prüfen. Eine Aktenkopie mit inaktivem Modul bleibt gesperrt. Die vollständige unabhängige Datenlesung erfolgt über den Gesamtausstieg.

## Sonntag · Zugänge

Alte Anmeldungen, Verknüpfungen und offene Sitzungen in OpenHealth und Keycloak prüfen. Dem neuen Team persönliche Zugänge mit der Rolle **Technische Administration** geben. Einen Aktenaufruf und eine Abfrage der Einträge mit diesem Zugang versuchen. Beide müssen scheitern. Die Rolle kann administrative Einstellungen ändern. Das Team benötigt dafür eine gesonderte Beauftragung. Serveradministration, Fernwartung, SSH-Schlüssel, Gerätekonten, Sicherungszugriff und Netzwerkzugänge separat prüfen und entziehen. Die Anwendungsrolle begrenzt keine Administratorrechte auf dem Betriebssystem.

Persönliche und delegierte Übungscodes sowie Abrufbelege aus der wiederhergestellten Sicherung erneut testen. Sie dürfen keinen weiteren Abruf erlauben. Bereits sichtbare oder ausgedruckte Inhalte können nicht zurückgeholt werden. Die Praxis gleicht Anfragen und letzte Entscheidungen telefonisch ab. Vor einer neuen Freigabe den Plan und seine Gültigkeit erneut prüfen. Eine neue Planfassung kann einen eigenen Code erhalten.

## Montag · Weiterarbeiten

Empfang und Behandlung melden sich getrennt an. Drei Nachweise und die Beziehung zwischen ursprünglichem und nachgeholtem Termin prüfen. Die restlichen drei Einheiten dokumentieren. Der Abschluss muss **sechs bestätigte Sitzungen, eine Absage und keinen offenen Ersatz** zeigen. Die Kontrollserie bleibt unverändert. Spätere Änderungen gegen die Ausfallliste abgleichen. Eine erneute Sicherung in ein weiteres leeres Ziel einspielen und den [vollständigen Offline-Ausstieg](ausstieg.md) mit eigener Prüfsumme lesen. Den erneuten Quellenabgleich einplanen.

| Ergebnis der unabhängigen Probe | Vorher vereinbart | Festgestellt |
| --- | --- | --- |
| Vom Ausfall bis zur ersten geprüften Buchung | ___ min | ___ min |
| Letzter erhaltener Vorgang und tatsächliche Lücke | ___ min | ___ min, ___ Vorgänge |
| Identifizierte Fehlstellen und erforderliche Hilfe | Zuständigkeit ___ | Maßnahme und Frist ___ |
| Verbliebene Zugänge und Gegenprüfung | Prüferkürzel ___ | Beleg und Gegenzeichnung ___ |
| Wiederanlauf der neuen Sicherung und Offline-Lesbarkeit | Zielgerät ___ | Paket, Prüfsummen und Datum ___ |

## Automatisch wiederholen

Der [Test](../server/standortprobe.test.ts) benötigt die Projektabhängigkeiten und lokal verfügbare PostgreSQL-Werkzeuge einschließlich `initdb`, `pg_ctl`, `pg_dump` und `pg_restore`. Unter einem gewöhnlichen lokalen Benutzerkonto ausführen.

```sh
npm run test:handoff-recovery
```

Jede Variante startet drei private Datenbankinstanzen mit Unix-Sockets. Auf dem zweiten System werden Sitzungssperre, Technikwechsel und Rückruf bei fehlender Quelle geprüft. Das dritte System prüft nach dem Abschluss den entschlüsselten Datenbestand einschließlich der erwarteten erneuten Sperre für den Marktplatz. Die Probe verwendet Testanmeldungen und misst nur die lokale Unterbrechung innerhalb des Tests. Sie deckt weder die Dauer einer echten Neuinstallation noch die Bedienung durch eine unabhängige Person ab.

Die getrennte [Compose-Prüfung](freigabe.md) mit `npm run release:check -- --worktree` erprobt Keycloak, die koordinierte Sicherung beider Datenbanken, den Rückweg nach einer fehlerhaften Migration, die Wartungsausgabe und einen unabhängigen Archivleser. Sie benötigt unter anderem Docker, Compose, Node, Python, OpenSSL und age. Für alle Prüfungen ausschließlich isolierte Testdaten und eigene Testschlüssel verwenden.

## Umfang begrenzen

`OPENHEALTH_DISABLED_FEATURES` vor dem Start als kommaseparierte Liste festlegen. Die [sechs bisherigen Bereiche](standortprobe.md#erweiterungen-einzeln-abschalten) bleiben einzeln steuerbar. Die folgenden Werte schalten jeweils die zugehörigen Laborwege ab.

| Wert | Wirkung |
| --- | --- |
| `maintenance` | Übergabeansicht und Diagnose-API aus. Der lokale Hostmonitor bleibt verwendbar. |
| `marketplace` | Marktplatzansicht und Übernahme aus. Rückrufe und ausstehende Abgleiche bleiben wirksam. |
| `devices` | Kein weiterer Geräteeingang. Bestätigte Akteneinträge bleiben lesbar. |
| `patientApp` | App-Zugriff und Weitergabe aus. Die einzelnen Portale sind separat schaltbar. |
| `planning` | Wochenvergleich und Arbeitsvorschläge aus. |
| `assistant` | Nur die Arbeitsvorschläge aus. Bereits bestätigte Aufgaben bleiben erhalten. |

Der Versuch ist keine Freigabe für echte Patientendaten. Vor einer unabhängigen Erprobung bleiben der Standort, reale Geräte, fachliche Entscheidungen, Verträge und Wartung offen.
