# Eine Serie in zwei Landesprofilen

**OpenHealth 10.0 Alpha · Testfall Nora Testfall Ufer · Nur erfundene Daten**

Zwei Testpraxen bearbeiten dieselbe Serie. Die Praxis in Deutschland und die Praxis auf der erfundenen Insel Auen haben getrennte Übungsstände. Der deutsche Beleg ist genauso fiktiv wie der der Insel. Die Codes dienen ausschließlich dem Vergleich.

## In fünf Minuten ausprobieren

Das ZIP entpacken und **landesmodule.html** zweimal öffnen, wahlweise auf zwei Geräten. Beide Seiten funktionieren offline. In einer neu gebauten Installation gibt es die Datei unter **Module → OpenHealth Studio → Connect & Research → Landesmodule laden**. Die Übung erhält keine Daten oder Berechtigungen der Installation. Die [zusätzliche Praxisprobe](landesmodule-serverprobe.md) testet Kalender und Physiotherapie über die vorhandene REST-API.

1. Im ersten Fenster **Deutschland**, im zweiten **Insel Auen** wählen. Die Probe im Folgenden auf beiden Seiten durchführen.
2. **Serie planen** legt sechs Termine an. **Termin absagen** streicht den 13. Januar. **Ersatz einplanen** ordnet den 14. Januar genau dieser Absage zu.
3. **Sitzung bestätigen** dreimal wählen. Mit **English** die Darstellung wechseln. Datum, Ortszeit, Dauer, Kennung und Profil müssen erhalten bleiben. Über **Deutsch** zurückwechseln.
4. **Regelwechsel prüfen** öffnet die Vorschau. Die bisherige Regel endet mit Ablauf des 14. Januar. Die Folgefassung 1.1.0 ergänzt die Regel ab 15. Januar. Quellen und Prüftage ansehen. Den Abgleich bestätigen und **Freigeben** wählen. Wird abgebrochen, bleibt der 15. Januar offen.
5. Die nächsten drei Sitzungen einzeln bestätigen. Jetzt stehen sechs bestätigte Termine und 180 Minuten auf der Übersicht. **Beleg erstellen** erzeugt die lokale Ausgabe. Unter **Beleg** kann sie gespeichert und gedruckt werden.
6. Unter **Vergleich** das **Prüfergebnis speichern** und der anderen Testpraxis nur die kleine Datei mit der Endung `.ohvergleich` geben. **Prüfergebnis einlesen** vergleicht sie mit dem eigenen Original. Für eine Einzelübung die vorbereitete Gegenstelle unter **Ergebnisse** oder **Beispiel vergleichen** verwenden.
7. Auf der Insel unter **Pflegewechsel** die **Korrektur prüfen**. Den Wechsel von Team B zu Team C wie unten beschrieben durchspielen. Die deutsche Fassung bleibt unverändert.

Unter **Stand sichern** den aktuellen Verlauf als `.ohserie` speichern. Für die spätere Fortsetzung auf der Startseite **Gespeicherten Stand öffnen** wählen. Die Seite prüft die Modulstände und spielt die einzelnen Schritte erneut ab. Eine falsche Reihenfolge wird abgewiesen. Beim Schließen gehen ungesicherte Schritte verloren.

## Welche Daten sind gemeinsam?

| Entscheidung | Zuständig | Prüfung |
| --- | --- | --- |
| Termin, Ersatz und Anzahl bestätigter Sitzungen | Kern | Der gestrichene Termin zählt nicht. Der Ersatz zählt einmal. |
| Aufbau des Leistungsbelegs | Fachmodul Physiotherapie | Die sechs bestätigten Leistungen ergeben 180 Minuten. |
| Kennung, Anzeige und örtlicher Testcode | Landesmodul | Am örtlichen Leistungstag gilt genau eine veröffentlichte Regelfassung. |
| Sprache der Oberfläche | Person am Gerät | Der Wechsel ändert keine Termine oder Geschäftsregeln. |

Die sechs Zeitpunkte am 11., 12., 14., 15., 18. und 19. Januar 2027 liegen jeweils um 09:00 UTC. In Deutschland zeigt die Übung 10:00 Uhr, auf der Insel 09:00 Uhr. Für das erfundene Profil ist die Zeitzone `Atlantic/Reykjavik` eine technische Testvorgabe. Es gibt keine fachliche Zuordnung zu einem weiteren Land.

## Vor dem Vergleich festgelegte Unterschiede

Der Vergleich verwendet die beiden Originalbelege der Fassung 1.1.0. Der Dateiinhalt bleibt beim Sprachwechsel gleich. In der Oberfläche können die Feldbezeichnungen übersetzt erscheinen. Für den Belegvergleich werden die Originaltitel verwendet.

| Feld im Beleg | Deutschland | Insel Auen |
| --- | --- | --- |
| module | country-de · DE · 1.1.0 | country-xz · XZ · 1.1.0 |
| title | Leistungsbeleg | Sitzungsnachweis |
| regionalId | DE-0042 | XZ-0042 |
| address | Probeweg 7, 00042 Testort | 7 Probeweg, Testort 00042 |
| timeZone | Europe/Berlin | Atlantic/Reykjavik |
| hours | 3,00 | 3.00 |
| sessions.date | 11.01.2027 bis 19.01.2027 | 2027-01-11 bis 2027-01-19 |
| sessions.time | 10:00 | 09:00 |
| sessions.rule.id | de-session | xz-session |
| sessions.rule.source | Prüftafel DE 2026 bzw. 2027 | Prüftafel XZ 2026 bzw. 2027 |
| sessions.rule.code | DE-A, dann DE-B | XZ-1, dann XZ-2 |

Die UTC-Zeitpunkte, der Bezug der Ersatzsitzung, die Minuten, der Fachbereich, die Serienkennung, die Regelfassungen und ihre Zeiträume sind gleich. Das Regelende ist exklusiv. Die ersten drei Sitzungen behalten die bisherige Fassung. Die letzten drei verwenden die neue. Die Vergleichsdatei enthält nur Format, Übungsmarkierung, Profilbezug, Serienkennung, Gesamtminuten und je Sitzung Zeitpunkt, Dauer, Ersatzbezug, Testcode und Regelfassung. Die empfangende Seite prüft alle Felder und rekonstruiert den Musterbeleg mit der verifizierten Gegenfassung. Die Vergleichsansicht zeigt deshalb auch öffentliche Beispielwerte, die nicht in der Datei stehen.

## Pflegewechsel und Rückweg

Die Ausgangsfassung 1.0.0, die Stichtagsfassung 1.1.0 und die Korrektur 1.1.1 stehen unter **Pflegewechsel** jeweils zum Download. In der Vorschau lässt sich eine passende Datei aus **Module** zum Abgleich auswählen. Die HTML-Seite akzeptiert nur die veröffentlichten Fassungen dieser Übung. Für eigene Module die [Prüfung im SDK](landesmodul-sdk.md) verwenden.

| Übergabe auf der Insel | Bisher | Danach |
| --- | --- | --- |
| Fassung und Zuständigkeit | 1.1.0 · Team B | 1.1.1 · Team C |
| Meldeweg | team-b@landesprobe.invalid | team-c@landesprobe.invalid |
| Angekündigtes Pflegeende | 31.12.2028 | 31.12.2028 |
| Name des Felds | Kennung | Inselkennung |
| Prüffälle | fünf | dieselben fünf |

Die Adressen sind Platzhalter. Für eine echte Übergabe wären die Betreuung, Frist und ein erreichbarer Meldeweg durch die beteiligten Organisationen zu bestätigen.

Die Übung prüft mit ECDSA P-256 die Testsignatur der Fassung. Sie vergleicht das Land und den SHA-256-Bezug zum Vorgänger. Bei einem Teamwechsel bestätigt das bisherige Team zusätzlich das neue Profil einschließlich des Folgeschlüssels, der Prüffälle und der Pflegeangaben. Die vollständigen Fingerabdrücke stehen unter **Quellen und Prüfsummen**. Die Vertrauensanker gehören zum Übungspaket. Seine Herkunft muss vor der Verwendung unabhängig geprüft werden.

Beide Prüfungen in der Vorschau bestätigen und **Freigeben** wählen. Unter **Beleg** zwischen **Original 1.1.0** und **Vorschau 1.1.1** wechseln. **Testbeleg speichern** sichert die gerade angezeigte Fassung. Zum Rückweg unter **Pflegewechsel → Rückwechsel prüfen** die Zuständigkeit und die frühere Fassung prüfen und **Vorversion wiederherstellen** wählen. Das Original, die sechs Nachweise und die Historie bleiben erhalten. Es gibt keinen Rückweg auf 1.0.0 für bereits bestätigte Leistungen ab dem Stichtag, weil dort ihre Regel fehlt.

## Wiederholung und unabhängige Prüfung

- Mit dem [SDK](landesmodul-sdk.md) die Profile in einem eigenen Arbeitsordner prüfen. Im Projekt führt `node --test scripts/country-author.mjs` die getrennte Neuerstellung des Inselprofils aus. Mit `COUNTRY_SDK` kann ein bereits entpacktes SDK angegeben werden.
- Die [Bauanleitung](landesmodule-paketbau.md) beschreibt zwei getrennte Paketbauten und den Vergleich. In den entpackten Quellen nach `npm ci` mit `node --import tsx --test web/country*.test.ts` die Landesregeln, Signaturen, Übernahmen und Rückwechsel prüfen.
- Im vollständigen Projekt `npm run test:country-recovery` für die [Praxisprobe mit Wiederherstellung](landesmodule-serverprobe.md) verwenden. Der fachliche Beleg entsteht in der lokalen Probe aus den Terminen und Nachweisen der Test-API. Weder ein zusätzlicher Serverdienst noch eine neue Datenbanktabelle wird benötigt.
- Für eine spätere unabhängige Beobachtung die folgenden Felder erst bei der Durchführung ausfüllen.

| Beobachtung | Team und Datum | Abweichung und Nachprüfung |
| --- | --- | --- |
| Eigene Quelle für das zweite Landesmodul und SDK-Ergebnis | | |
| Paketbau und Abgleich mit dem unabhängig erhaltenen Fingerabdruck | | |
| Sechs bestätigte Sitzungen und Prüfung der elf regionalen Felder | | |
| Übernahme der Betreuung, erreichbarer Meldeweg und Pflegeende | | |
| Wiederherstellung des Originals nach der Korrektur | | |

Die Übung nutzt lesbare Dateien. Nur die Landesfassungen tragen Testsignaturen. Belege, Übungsstände und Vergleichsdateien bestätigen keine Identität. Keine echten Daten eintragen. Örtliche Fachprüfung, organisatorisch unabhängige Teams, verbindliche Wartung und Freigabe bleiben offen.
