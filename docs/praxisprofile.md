# Praxisprofile austauschen

Laborprobe mit synthetischen Daten · [Geführte Einrichtung](einrichtung.md) · [Formularbaukasten](entwurfsassistent.md) · [Regeln](workflows.md)

Unter **Einstellungen → Praxisprofile** kann die Praxisleitung ausgewählte
Bausteine einer anderen lokalen Installation zur Verfügung stellen.
Das Profil enthält weder einen Datenbankstand noch Wiederherstellungsschlüssel.
Für den [Wiederanlauf](wiederanlauf.md) bleibt eine eigene Sicherung notwendig.

## Die erste Praxis erstellt das Profil

1. Unter **Praxis** eine leere Vorlage anlegen, etwa „Termininfo“ mit dem
   Text „Bitte bei {{Rolle}} melden und in {{Raum}} warten.“ Die Platzhalter
   können im Vorlagentext oder im Titel einer pausierten Aufgabenregel stehen.
2. **Praxisprofile → Profil erstellen** öffnen. Jeden Inhalt einzeln ansehen.
   Auch Formularbezeichnungen, Beschreibungen, Auswahlwerte und freie Texte
   können vertrauliche Angaben enthalten. Persönliche Angaben, Adressen oder
   Schlüssel vor der Freigabe entfernen. Die Anwendung erkennt solche Angaben
   im Freitext nicht zuverlässig.
3. Geeignete Bausteine einzeln mit **Geprüft und aufnehmen** auswählen.
   Aktive Regeln werden nicht angeboten. Bei leeren Formularen das vollständige
   Manifest aufklappen und prüfen.
4. Über **Profil herunterladen** eine unverschlüsselte JSON-Datei erzeugen.
   Der Umfang beträgt höchstens 100 Bausteine und 192 KiB. Nur über einen
   für die Probe vorgesehenen geschützten Weg weitergeben.

| Baustein | Enthalten | Verhalten in der Zielpraxis |
| --- | --- | --- |
| Modul | Kennung, Version und SHA-256 des Manifests | Erfordert die passende lokale Katalogfassung und ihre Abhängigkeiten. Keine Nachinstallation aus dem Netz. |
| Einfaches lokales Formular | Deklarativer Aufbau einschließlich leerer Folgeformulare | Neue Installation bleibt inaktiv. Nur die Praxisleitung erhält zunächst Formularrechte. |
| Leere Vorlage | Name und Text | Platzhalter werden in den Text eingesetzt. Eine gleichnamige Vorlage mit anderem Text bleibt geschützt. |
| Pausierte Regel | Name, Auslöser, Aufgabentitel und Frist | Bleibt pausiert. Zuweisung, Personenfilter und Hinweis entfallen. Vor einer Aktivierung alle Bedingungen erneut prüfen. |

Der Export liest keine Akten, Antworten oder Zugangsdaten. Standortadressen,
Konten, Rollenberechtigungen, Protokolle und Schlüssel sind keine Bestandteile
des Dateiformats. Die Modulprüfung vergleicht den lokalen Stand. Eine
Prüfsumme allein belegt keine Herkunft des Pakets.

## Die zweite Praxis prüft und übernimmt

1. **Profil einlesen** wählen und die erhaltene Datei lokal öffnen. In der
   Inhaltsliste Herkunft, benötigte Versionen und angeforderte Rechte prüfen.
   Ein Konflikt sperrt die Übernahme der gesamten Auswahl. **Abbrechen**
   verwirft die Vorschau ohne Änderungen.
2. Für den Beispieltext unter **Lokal zuordnen** die eigene Rolle „Empfang“
   und einen vorhandenen Raum wie „Süd“ wählen. **Vorschau aktualisieren**
   zeigt den endgültigen Text. Pro Auswahl ist ein Raum und eine Rolle
   zuordenbar. Die Zuordnung ersetzt Platzhalter in Texten. Sie vergibt
   keine Rechte, weist keine Konten zu und reserviert keinen Raum.
3. Eine abweichende Vorlage über **Aus Auswahl entfernen** auslassen.
   Die Vorschau wird erneut geprüft. Bei fehlenden Modulabhängigkeiten
   die benötigten Versionen im lokalen Katalog bereitstellen oder das
   betroffene Modul auslassen.
4. Erst nach inhaltlicher Prüfung die Auswahl bestätigen und **Auswahl
   übernehmen** wählen. Andere Änderungen an der Praxis können eine erneute
   Vorschau erforderlich machen. Die Übernahme fügt nur neue Bausteine hinzu.
   Identische Einträge werden bei einer Wiederholung übersprungen.
5. Unter **Module** und **Aufgaben → Workflows** die lokalen Prüfungen und
   Freigaben durchführen. Bei Formularen und Regeln bleiben Aktivierung,
   Berechtigungen und tatsächliche Zuständigkeiten getrennte Entscheidungen.

## Profilübernahme und Wiederherstellung im Labor

`npm run test:profile-recovery` führt den
[Übergabetest für 2.0](../server/profile-handover.test.ts) in zwei
temporären PostgreSQL-Instanzen auf einem Rechner aus. Für diese Probe
unter macOS oder Linux die Projektabhängigkeiten, Python 3 und die
PostgreSQL-Werkzeuge `initdb`, `pg_ctl`, `pg_dump` und `pg_restore`
im Suchpfad bereitstellen. Als normales Benutzerkonto ausführen.

Die erste Instanz enthält zwei getrennte Testbestände mit je vier
Konten und einer eigenen Physiotherapieserie. Die zweite Testpraxis
übernimmt ausgewählte Bausteine und bearbeitet ihren Fall mit Absage,
Ersatz, Vertretung, Nachtrag und Abschluss. Die Probe vergleicht alte
und neue Formularfassungen und liest das Archiv bei deaktiviertem Modul.

Anschließend sichert die Probe ausschließlich das Datenbankschema der
empfangenden Praxis und spielt es in die leere zweite Instanz ein.
Das Wiederanlaufverfahren prüft den Datenschlüssel und die Protokollkette
und verwirft die alten Sitzungen. Der [unabhängige Leser](ausstieg.md)
prüft den neu erstellten Gesamtausstieg mit Bericht, Nachtrag und sechs
dokumentierten Einheiten. Die Datenbanken verwenden nur private lokale
Sockets. Zum Schluss beendet die Probe beide Instanzen und entfernt ihre
temporären Verzeichnisse.

Die Probe nutzt synthetische Anmeldungen und einen flüchtigen Testschlüssel.
Der [vollständige Wiederanlauf](wiederanlauf.md) mit Keycloak, gesicherter
Konfiguration und unabhängig verwahrten Schlüsseln auf der Hardware
einer zweiten Praxis steht weiter aus.

## API und Nachweis

Alle Pfade unter `/api/v1/profiles` erfordern eine unbeschränkte Praxisleitung
mit Rechten für Einrichtung und Workflows. Schreibzugriffe unterstützen den
üblichen `Idempotency-Key`.

| Anfrage | Wirkung |
| --- | --- |
| `GET /` | Exportfähige Bausteine mit inhaltsbezogenen Kennungen lesen. |
| `POST /export` | Einzeln geprüfte Kennungen in `reviewed` übergeben. Änderungen seit der Auswahl sperren die Ausgabe. |
| `POST /preview` | `profile` und `mapping` prüfen. Bei konfliktfreier Auswahl enthält die Antwort ein an Sitzung, Inhalt, Zuordnung und Vorschau gebundenes Token. |
| `POST /commit` | Identische Auswahl und Zuordnung mit `token` und `confirmed` gleich `true` nochmals prüfen und in einer Transaktion übernehmen. |

[API-Probe mit zwei Testpraxen](../server/profiles.test.ts) · [Browserprobe mit getrennten Sitzungen](../scripts/profiles-browser.mjs)
