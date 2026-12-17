# OpenHealth Studio · Eine Sprachgruppe übergeben

Die Laborprobe 4.1 bis 5.0 verwendet **nur erfundene Daten**. Zwei getrennte
Testinstallationen bilden die Praxen A und B ab. Das Pflege-Team C
benötigt ausschließlich den Projektstand und die [SDK-Werkstatt](sdk-werkstatt.md).
Abrechnung, Raumplanung und Einträge im zentralen Kalender gehören nicht
zur Platzvergabe. Der unabhängige Versuch durch externe Teams ist offen.

## Landesmodule ab 10.0 Alpha

Unter **Connect & Research → Landesmodule laden** die HTML-Datei
speichern. In der [Landesprobe](landesmodule.md) übernehmen zwei getrennte
Testpraxen je sechs bestätigte Sitzungen in einen lokalen Beleg.
Das Profil bestimmt die Ortszeit und die Codes. Die Sprachwahl bleibt
unabhängig. Eine signierte Testkorrektur übergibt die Betreuung eines
Profils, ohne die aktuelle Installation oder ihre Rechte zu verändern.

## Entlassungsprobe ab 9.0 Alpha

Unter **Connect & Research → Nach der Entlassung** die beiden HTML-Dateien
lokal speichern. Die [Entlassungsprobe](entlassung.md) führt durch sechs
getrennte Beispieldatenbestände. **Für Lea ausgeben** erzeugt die Datei für
die [persönliche Übersicht](notfalluebersicht.md). Weder das Gruppenprojekt
noch ein Patientenbestand werden übernommen.

## Praxis A · Projekt mit sechs Plätzen

Als Praxisleitung **Module → OpenHealth Studio** öffnen. Das Beispiel
**Sprachgruppe** hat die Kennung `gruppenangebot`. Es verwendet API v1
und das deklarative Profil `reservations`. Das Profil lässt pro Modul
und lokaler Uhrzeit einen Gruppentermin zu. Für parallele Angebote mit
derselben Startminute getrennte Modulkennungen wählen.

1. Im **Entwurf** Namen, Kennung, Version und Herausgeber eintragen.
   Sechs Plätze und die Warteliste wählen. Die Bezeichnungen der Formulare
   und des Pflichtfelds der Rückmeldung anpassen. Weitere Textfelder
   sind optional. Kennungen müssen eindeutig sein.
2. Unter **Quelle, Anleitung und Zuständigkeiten** Herkunft, Lizenz,
   Beschreibung, Änderung, Pflege und Vertretung ergänzen. Unter
   **Schulungsfall und eigene Modulprobe** Lernziel und zwei frei
   erfundene Rückmeldungen prüfen.
3. In der **Rollenvorschau** zwischen Empfang und Behandlung wechseln.
   Die Belegung ist in beiden Ansichten gleich. Nur die Behandlung
   sieht die persönliche Rückmeldung. Für jede Ansicht lässt sich das
   vorgeschlagene Schreibrecht einzeln abwählen. Die Vorschau verändert
   keine Konten, Rollen oder Akten.
4. Unter **Prüfen & übergeben** die automatische Probe und die Rechte
   ansehen. Die beiden Reihenfolgen gleichzeitiger Anfragen werden lokal
   durchgespielt. Eigene Schritte lassen sich in `studio.json` unter
   `probe` ergänzen. Die feste Gegenprobe bleibt bestehen. Eine falsche
   Erwartung wie zwei Zusagen für einen letzten Platz stoppt das Einlesen.
5. Die Dateien lokal herunterladen. Der Entwurf bleibt nur während der
   Arbeit im Modulkatalog im Speicher. Beim Verlassen des Katalogs oder
   Neuladen der Seite gehen ungesicherte Änderungen verloren.

| Datei | Inhalt und Verwendung |
| --- | --- |
| `studio.json` | Bearbeitbarer Quellstand mit Regeln, Rollenwünschen, Zuständigkeiten, Prüfschritten und Schulungsfall. Über **Projekt öffnen** erneut laden. |
| `manifest.json` | Installierbare Formulare, Version, Änderungen, Regeln und angeforderte Modulrechte. |
| `probe.json` und `lesson.json` | Prüfschritte und Schulungsfall für die Offline-Werkstatt. |
| `rechte.json` | Vorschlag für die beiden Rollen einschließlich ihrer Voraussetzungen. |
| `pruefung.json` | Ergebnisse beider möglichen Reihenfolgen und der eigenen Probe. |
| `Anleitung.txt` | Übergabe mit Herkunft, Pflege, Vertretung, Ablauf und Prüfschritten. |

Die Dateien sind unverschlüsselt und unsigniert. Herkunft über einen
gesonderten Kanal prüfen. Nur die drei Dateien des
[Beispielordners](examples/gruppenangebot/) für die Werkstatt zusammenlegen.
Im entpackten SDK mit `node sdk.cjs probe beispiele/gruppenangebot` prüfen.
Für ein eigenes Projekt den Ordner nach der Kennung benennen und den Pfad
im Befehl entsprechend ersetzen. Das SDK führt ausschließlich seine
eigenen Funktionen aus. Keine fremden Startskripte übernehmen.

## Praxis B · Vier Plätze und getrennte Rollen

Auf einer zweiten Testinstallation **Projekt öffnen** wählen und die
`studio.json` von A einlesen. Vor der ersten Installation **Plätze pro
Termin** auf vier setzen. Die Standardprobe passt sich an. Bei eigenen
Prüfschritten die Erwartungswerte ebenfalls anpassen oder die Standardprobe
einsetzen. Die lokale Fassung gesondert sichern. In A und B anschließend
**Prüfen & übergeben → Zur Manifestprüfung** wählen. Version, Quelle und
Formulare im [Modulkatalog](modulkatalog.md) kontrollieren.
**Installieren** legt das Modul inaktiv an. **Aktivieren** ist ein eigener
Schritt. Die Praxisleitung erhält die Formularrechte automatisch.

Für die Testkonten unter **Einstellungen → Rollen & Rechte** eigene Rollen
anlegen und unter **Team** zuordnen. Die vorgeschlagenen Rechte für das
Beispiel mit beiden Schreibrechten sind hier aufgeführt.

| Rolle | Rechte |
| --- | --- |
| Empfang | `core.patients.read`, `gruppenangebot.booking.read`, `gruppenangebot.booking.write` |
| Behandlung | `core.patients.read`, `core.records.read`, `core.records.write`, `gruppenangebot.booking.read`, `gruppenangebot.feedback.read`, `gruppenangebot.feedback.write` |

Die Anwendung ergänzt benötigte Voraussetzungen. Alle Rollen eines Kontos
gelten gemeinsam. Für die Trennungsprobe je Konto nur die jeweilige neue
Rolle vergeben. Unter **Patienten** die Testperson auswählen und
**Sprachgruppe** öffnen. Die erste Anmeldung legt den Gruppentermin an.
Die Belegung zeigt die Gesamtzahlen und die Anmeldung dieser Person.
Die Behandlung dokumentiert für eine bestätigte Buchung in der jeweiligen
Akte. Namen Dritter und fremde Rückmeldungen aus Freitexten heraushalten.

### Probe am Empfang

- In **Academy** im Studio zunächst dem geführten Fall folgen. Absage
  erfassen, die wartende Person bestätigen, zur Behandlung wechseln
  und deren persönliche Rückmeldung prüfen. Anschließend den zweiten
  Fall ohne Hinweise lösen. **Übung zurücksetzen** stellt den ersten
  Fall wieder her. Die Übung arbeitet nur mit Testnummern im Browser.
- Im installierten Modul in B drei Testpersonen zum gleichen Termin
  anmelden. Auf zwei Arbeitsplätzen mit getrennten Konten gleichzeitig
  zwei weitere Personen für diesen Termin anmelden. Beide stimmen der
  Warteliste zu. Nach **Belegung aktualisieren** müssen vier Buchungen
  und genau ein Wartelistenwunsch vorliegen.
- Eine bestätigte Anmeldung über **Platz absagen → Absage bestätigen**
  beenden. Im praxisweit berechtigten Empfangskonto **Nachrückende für
  freie Plätze anzeigen** wählen. Die erste wartende Person aufrufen und
  nach Rücksprache **Nachrücken → Nachrücken bestätigen** wählen. Ergebnis
  sind vier Buchungen und eine leere Warteliste.
- Als Behandlung für zwei Personen unterschiedliche Rückmeldungen erfassen.
  Am Empfang dürfen beide Texte verborgen bleiben. In der
  [Aktenkopie](aktenkopie.md) für die erste Person dürfen nur deren Angaben
  erscheinen. Die [Partnerprobe](partner-exchange.md) nutzt getrennte
  Beispieldaten ohne Verbindung zum Praxisbestand.

## Team C · Eine neue Version pflegen

1. Im Studio den ursprünglichen Quellstand aus A öffnen und
   **Folgeversion anlegen** wählen. Herausgeber, Pflege und Änderung
   dokumentieren. Mit **Optionales Feld ergänzen** etwa das Textfeld
   „Hilfsmittel“ hinzufügen. Die bisherigen Kennungen und Bedeutungen
   beibehalten. Probe wiederholen und die neue `studio.json` ausgeben.
2. Vor dem Update einen [Wiederanlauf](wiederanlauf.md) der bisherigen
   Fassung auf einem getrennten Ziel prüfen. In beiden Praxen auf
   getrennten Kopien die neue Datei im Studio öffnen. **Prüfen &
   übergeben → Update prüfen** zeigt Herkunft, Versionswechsel, zusätzliche
   Felder, lokale Regeln und den Prüfwert beider Manifeststände.
3. Die lokale Platzgrenze muss in A bei sechs und in B bei vier bleiben.
   Auch die lokale Wartelistenregel bleibt erhalten. Die Updatevorschau
   spielt die Standardprobe erneut mit den lokalen Regeln durch. Die
   eigenen Prüfschritte beziehen sich auf die Projektvorgaben. Geänderte Rechte,
   entfernte Felder oder ein fehlender Versionsbezug sperren das Update.
   Über neue Rollenrechte entscheidet die Praxisleitung einzeln außerhalb
   der Aktualisierung. Die Prüfung nach jeder Änderung wiederholen.
4. Nach Bestätigung **Update installieren** wählen. Vorhandene Buchungen
   und ältere Rückmeldungen prüfen. Einen weiteren Eintrag mit dem neuen
   optionalen Feld speichern. Nach Deaktivierung über **Modularchiv**
   beide Fassungen in der jeweiligen Akte öffnen.
5. Für den Rückweg die frühere Fassung aus ihrer geprüften Sicherung in
   ein separates leeres Ziel einspielen. Spätere Änderungen gesondert
   abgleichen. Ein direktes Downgrade über das Studio ist gesperrt.

## Automatisch wiederholen

Nach der [Einrichtung der Entwicklungsumgebung](../README.md) im
Projektordner `npm run test:group-recovery` ausführen. Dafür werden
`initdb`, `pg_ctl`, `pg_dump` und `pg_restore` im Suchpfad benötigt.
Den Befehl als normaler Benutzer ausführen. Er startet zwei kurzlebige
PostgreSQL-Instanzen über private Unix-Sockets. Die Probe sichert den
Stand vor der Aktualisierung, stellt ihn in einem leeren Ziel wieder her
und prüft die frühere Fassung. Beide Instanzen werden anschließend entfernt.
Die Testkonten verwenden einen simulierten Identitätsdienst. Die
[Betriebsprobe](wiederanlauf.md) mit Keycloak erfolgt getrennt.

## Versuch protokollieren

| Arbeitsschritt | Team A | Praxis B | Team C |
| --- | --- | --- | --- |
| Unabhängigkeit, Auftrag und geprüfte Version | offen | offen | offen |
| Dauer bis zur ersten erfolgreichen Buchung | offen | offen | offen |
| Benötigte Hilfe und Lücken in der Anleitung | offen | offen | offen |
| Fehler bei Übernahme und Wiederherstellung | offen | offen | offen |
| Erforderliche Änderungen am Kern | offen | offen | offen |
| Trennung der Daten und Rechte kontrolliert | offen | offen | offen |
| Zuständige Person und nächster Prüftermin | offen | offen | offen |

Bei Doppelbuchung, unberechtigtem Einblick oder Datenverlust den betroffenen
Versuch abbrechen. Den Befund mit Testdaten wiederholbar machen und einen
Regressionstest ergänzen. Die [automatisierte Übergabeprobe](../server/modules/reservations.test.ts)
und der [Browserdurchlauf](../scripts/studio-browser.mjs) prüfen den
technischen Ablauf. Sie belegen keine externe Übernahme oder Betriebsfreigabe.
